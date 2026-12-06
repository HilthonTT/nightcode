import { zValidator } from "@hono/zod-validator";
import type { Prisma } from "@nightcode/database";
import { db } from "@nightcode/database/client";
import {
  type Effort,
  effortSchema,
  getToolContracts,
  type ModeType,
  modeSchema,
  projectContextSchema,
  SUMMARY_PREFIX,
  type ToolContracts,
} from "@nightcode/shared";
import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  generateText,
  type InferUITools,
  type LanguageModelUsage,
  streamText,
  toUIMessageStream,
  type UIMessage,
  validateUIMessages,
} from "ai";
import { Hono } from "hono";
import { z } from "zod";
import { getEnv } from "../env";
import { billUsage, creditsFor } from "../lib/billing";
import { closeOpenToolCalls, countSteps } from "../lib/chat-messages";
import { logger } from "../lib/logger";
import { isSupportedChatModel, resolveChatModel } from "../lib/models";
import { withPromptCache } from "../lib/prompt-cache";
import { invalidBody } from "../lib/validation";
import type { AuthenticatedEnv } from "../middleware/require-auth";
import { requireCreditsBalance } from "../middleware/require-credits-balance";
import { buildSystemPrompt } from "../system-prompt";

export type ChatMessageMetadata = {
  mode?: ModeType;
  model?: string;
  effort?: Effort;
  durationMs?: number;
  /** Usage of the latest model call. */
  usage?: LanguageModelUsage;
  /** Prompt plus output of the latest call: how full the context is. */
  contextTokens?: number;
  /** Credits charged for this whole reply so far. */
  credits?: number;
  /** This message is a /compact summary of what came before. */
  summary?: boolean;
};

type NightcodeUIMessage = UIMessage<
  ChatMessageMetadata,
  never,
  InferUITools<ToolContracts>
>;

/** The client sends at most the newest few messages; the rest is stored. */
const MAX_MESSAGES_PER_REQUEST = 4;

const messageSchema = z
  .looseObject({
    id: z.string().min(1).max(200),
    // Clients may not send system messages.
    role: z.enum(["user", "assistant"]),
    parts: z.array(z.unknown()).max(1000),
    metadata: z.unknown().optional(),
  })
  .transform((value) => value as unknown as NightcodeUIMessage);

const modelSchema = z
  .string()
  .refine(isSupportedChatModel, "Unsupported model");

const submitSchema = z.object({
  id: z.string().min(1).max(200),
  messages: z.array(messageSchema).min(1).max(MAX_MESSAGES_PER_REQUEST),
  mode: modeSchema,
  model: modelSchema,
  effort: effortSchema.optional(),
  context: projectContextSchema.optional(),
});

const compactSchema = z.object({
  id: z.string().min(1).max(200),
  model: modelSchema,
  effort: effortSchema.optional(),
});

const COMPACT_PROMPT = `Summarize this conversation so you can continue the work from the summary alone; the messages before it will be removed.

Include:
- What the user asked for, and any preferences or constraints they gave
- What has been done: files read, created and changed (with paths), commands run and their results
- Decisions made and why
- What is left to do, and the next step

Be specific (paths, names, errors) and concise. Write the summary only.`;

/** Aborts when the client goes away or the call runs too long. */
function callSignal(request: Request) {
  return AbortSignal.any([
    request.signal,
    AbortSignal.timeout(getEnv().MAX_STEP_DURATION_MS),
  ]);
}

function storedMessages(value: unknown): NightcodeUIMessage[] {
  return Array.isArray(value) ? (value as NightcodeUIMessage[]) : [];
}

const app = new Hono<AuthenticatedEnv>()
  .post(
    "/",
    requireCreditsBalance,
    zValidator("json", submitSchema, invalidBody),
    async (c) => {
      const userId = c.get("userId");
      const { id, messages, mode, model, effort, context } =
        c.req.valid("json");

      const session = await db.session.findUnique({
        where: { id, userId },
      });

      if (!session) {
        return c.json({ error: "Session not found" }, 404);
      }

      const startTime = Date.now();
      const tools = getToolContracts(mode);
      const resolvedModel = resolveChatModel(model, { effort });
      const mergedMessages = [...storedMessages(session.messages)];

      for (const message of messages) {
        const incomingMessage = {
          ...message,
          metadata: { ...message.metadata, mode, model },
        } satisfies NightcodeUIMessage;

        const existingMessageIndex = mergedMessages.findIndex(
          (m) => m.id === incomingMessage.id,
        );
        if (existingMessageIndex === -1) {
          mergedMessages.push(incomingMessage);
        } else {
          mergedMessages[existingMessageIndex] = incomingMessage;
        }
      }

      let nextMessages: NightcodeUIMessage[];
      try {
        nextMessages = await validateUIMessages<NightcodeUIMessage>({
          messages: mergedMessages,
          tools,
        });
      } catch (error) {
        logger.warn("Rejected invalid chat messages", {
          sessionId: id,
          error,
        });
        return c.json({ error: "Invalid messages" }, 400);
      }

      const modelMessages = await convertToModelMessages(nextMessages, {
        tools,
      });
      const prompt = withPromptCache(
        resolvedModel.provider,
        buildSystemPrompt({ mode, context }),
        modelMessages,
      );

      // A continued reply adds to the credits it already used.
      const continued = nextMessages.at(-1);
      const creditsSoFar =
        continued?.role === "assistant"
          ? (continued.metadata?.credits ?? 0)
          : 0;
      let stepUsage: LanguageModelUsage | null = null;

      const result = streamText({
        model: resolvedModel.model,
        system: prompt.system,
        messages: prompt.messages,
        tools,
        providerOptions: resolvedModel.providerOptions,
        abortSignal: callSignal(c.req.raw),
        onEnd: (event) => {
          stepUsage = event.usage;
        },
      });

      const stream = toUIMessageStream({
        stream: result.stream,
        tools,
        originalMessages: nextMessages,
        // Without this the reply has an empty id, and every billing event
        // id would be the same (Polar would drop all but the first).
        generateMessageId: generateId,
        messageMetadata({ part }) {
          if (part.type === "start") {
            return { mode, model, effort: resolvedModel.effort };
          }

          if (part.type !== "finish") {
            return undefined;
          }

          const usage = part.totalUsage;
          const credits = creditsFor(resolvedModel, usage) ?? 0;
          return {
            mode,
            model,
            effort: resolvedModel.effort,
            durationMs: Date.now() - startTime,
            usage,
            contextTokens: (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0),
            credits: creditsSoFar + credits,
          } satisfies ChatMessageMetadata;
        },
        async onEnd(event) {
          // Save every step, including one that ends in tool calls or was
          // stopped, so quitting mid-turn never loses the conversation.
          try {
            await db.session.update({
              where: { id, userId },
              data: {
                messages: event.messages.map(
                  closeOpenToolCalls,
                ) as unknown as Prisma.InputJsonValue,
              },
            });
          } catch (error) {
            logger.error("Failed to save chat messages", {
              error,
              sessionId: id,
            });
          }

          // Every step is a separate request, so each one is billed. Providers
          // report no usage for a step that was stopped part-way.
          if (!stepUsage) {
            return;
          }
          await billUsage({
            userId,
            model: resolvedModel,
            usage: stepUsage,
            // One id per step: a retried request is not billed twice.
            eventId: `chat-messages:${event.responseMessage.id}:${countSteps(event.responseMessage)}`,
          });
        },
        onError(error) {
          logger.error("Chat stream failed", { error, sessionId: id });
          return error instanceof Error ? error.message : String(error);
        },
      });

      return createUIMessageStreamResponse({
        stream,
        // Keep reading after the client disconnects so onEnd still runs.
        consumeSseStream: consumeStream,
      });
    },
  )
  .post(
    "/compact",
    requireCreditsBalance,
    zValidator("json", compactSchema, invalidBody),
    async (c) => {
      const userId = c.get("userId");
      const { id, model, effort } = c.req.valid("json");

      const session = await db.session.findUnique({ where: { id, userId } });
      if (!session) {
        return c.json({ error: "Session not found" }, 404);
      }
      const messages = storedMessages(session.messages).map(closeOpenToolCalls);
      if (messages.length < 2) {
        return c.json({ error: "Nothing to compact yet" }, 400);
      }

      const mode = messages.findLast((m) => m.metadata?.mode)?.metadata?.mode;
      const tools = getToolContracts(mode ?? "BUILD");
      const resolvedModel = resolveChatModel(model, { effort });
      const modelMessages = await convertToModelMessages(messages, { tools });

      const result = await generateText({
        model: resolvedModel.model,
        system:
          "You write concise, complete hand-off summaries of coding sessions.",
        messages: [...modelMessages, { role: "user", content: COMPACT_PROMPT }],
        tools,
        toolChoice: "none",
        providerOptions: resolvedModel.providerOptions,
        abortSignal: callSignal(c.req.raw),
      });

      const summary: NightcodeUIMessage = {
        id: generateId(),
        role: "user",
        parts: [
          {
            type: "text",
            text: `${SUMMARY_PREFIX}\n\n${result.text.trim()}`,
          },
        ],
        metadata: { summary: true, mode, model },
      };

      await db.session.update({
        where: { id, userId },
        data: { messages: [summary] as unknown as Prisma.InputJsonValue },
      });
      await billUsage({
        userId,
        model: resolvedModel,
        usage: result.usage,
        eventId: `compact:${id}:${summary.id}`,
      });

      logger.info("Compacted session", {
        sessionId: id,
        messagesBefore: messages.length,
      });
      return c.json({ messages: [summary] });
    },
  );

export default app;
