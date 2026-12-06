import { zValidator } from "@hono/zod-validator";
import type { Prisma } from "@nightcode/database";
import { db } from "@nightcode/database/client";
import {
  getToolContracts,
  type ModeType,
  modeSchema,
  type ToolContracts,
} from "@nightcode/shared";
import {
  consumeStream,
  convertToModelMessages,
  createUIMessageStreamResponse,
  type InferUITools,
  type LanguageModelUsage,
  streamText,
  toUIMessageStream,
  type UIMessage,
  validateUIMessages,
} from "ai";
import { Hono } from "hono";
import { z } from "zod";
import { closeOpenToolCalls, countSteps } from "../lib/chat-messages";
import { calculateCreditsForUsage } from "../lib/credits";
import { isSupportedChatModel, resolveChatModel } from "../lib/models";
import { ingestAiUsage } from "../lib/polar";
import type { AuthenticatedEnv } from "../middleware/require-auth";
import { requireCreditsBalance } from "../middleware/require-credits-balance";
import { buildSystemPrompt } from "../system-prompt";

type ChatMessageMetadata = {
  mode?: ModeType;
  model?: string;
  durationMs?: number;
  usage?: LanguageModelUsage;
};

type NightcodeUIMessage = UIMessage<
  ChatMessageMetadata,
  never,
  InferUITools<ToolContracts>
>;

const submitSchema = z.object({
  id: z.string(),
  messages: z
    .array(
      z.custom<NightcodeUIMessage>((value) => {
        return (
          value !== null &&
          typeof value === "object" &&
          "id" in value &&
          "parts" in value
        );
      }),
    )
    .min(1),
  mode: modeSchema,
  model: z.string().refine(isSupportedChatModel, "Unsupported model"),
});

const submitValidator = zValidator("json", submitSchema, (result, c) => {
  if (!result.success) {
    return c.json({ error: "Invalid request body" }, 400);
  }
});

const app = new Hono<AuthenticatedEnv>().post(
  "/",
  requireCreditsBalance,
  submitValidator,
  async (c) => {
    const userId = c.get("userId");
    const { id, messages, mode, model } = c.req.valid("json");

    const session = await db.session.findUnique({
      where: {
        id,
        userId,
      },
    });

    if (!session) {
      return c.json({ error: "Session not found " }, 404);
    }

    const startTime = Date.now();
    const tools = getToolContracts(mode);
    const resolvedModel = resolveChatModel(model);
    const previousMesages = Array.isArray(session.messages)
      ? (session.messages as unknown as NightcodeUIMessage[])
      : [];

    const mergedMessages = [...previousMesages];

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

    const nextMessages = await validateUIMessages<NightcodeUIMessage>({
      messages: mergedMessages,
      tools,
    });

    const modelMessages = await convertToModelMessages(nextMessages, { tools });
    let completedUsage: LanguageModelUsage | null = null;

    const result = streamText({
      model: resolvedModel.model,
      system: buildSystemPrompt({ mode }),
      messages: modelMessages,
      tools,
      providerOptions: resolvedModel.providerOptions,
      // Stop generating (and paying for) a reply nobody is reading.
      abortSignal: c.req.raw.signal,
      onEnd: (event) => {
        completedUsage = event.usage;
      },
    });

    const stream = toUIMessageStream({
      stream: result.stream,
      tools,
      originalMessages: nextMessages,
      messageMetadata({ part }) {
        if (part.type === "start") {
          return { mode, model };
        }

        if (part.type !== "finish") {
          return undefined;
        }

        return {
          mode,
          model,
          durationMs: Date.now() - startTime,
          ...(completedUsage ? { usage: completedUsage } : {}),
        };
      },
      async onEnd(event) {
        // Save every step, including one that ends in tool calls or was
        // stopped, so quitting mid-turn never loses the conversation.
        try {
          await db.session.update({
            where: {
              id,
              userId,
            },
            data: {
              messages: event.messages.map(
                closeOpenToolCalls,
              ) as unknown as Prisma.InputJsonValue,
            },
          });
        } catch (error) {
          console.error("Failed to save chat messages", {
            error,
            sessionId: id,
          });
        }

        // Every step is a separate request, so each one is billed. Providers
        // report no usage for a step that was stopped part-way.
        if (!completedUsage) {
          return;
        }

        try {
          const billableUsage = calculateCreditsForUsage({
            provider: resolvedModel.provider,
            model: resolvedModel.modelId,
            usage: completedUsage,
          });

          await ingestAiUsage({
            externalCustomerId: userId,
            // One id per step: a retried request is not billed twice.
            eventId: `chat-messages:${event.responseMessage.id}:${countSteps(event.responseMessage)}`,
            credits: billableUsage.credits,
          });
        } catch (error) {
          console.error("Failed to ingest Polar AI usage for chat message", {
            error,
            sessionId: id,
            messageId: event.responseMessage.id,
            userId,
          });
        }
      },
      onError(error) {
        return error instanceof Error ? error.message : String(error);
      },
    });

    return createUIMessageStreamResponse({
      stream,
      // Keep reading after the client disconnects so onEnd still runs.
      consumeSseStream: consumeStream,
    });
  },
);

export default app;
