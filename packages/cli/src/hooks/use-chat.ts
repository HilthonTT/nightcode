import { useChat as useAiChat } from "@ai-sdk/react";
import type { ChatMessageMetadata as ServerMessageMetadata } from "@nightcode/server";
import type {
  Effort,
  ModeType,
  ProjectContext,
  SupportedChatModelId,
  ToolContracts,
} from "@nightcode/shared";
import {
  DefaultChatTransport,
  type InferUITools,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import { useCallback, useMemo, useRef, useState } from "react";
import { apiClient } from "../lib/api-client";
import { getAuth } from "../lib/auth";
import { CheckpointStore } from "../lib/checkpoints";
import { getErrorMessage } from "../lib/http-errors";
import { executeLocalTool } from "../lib/local-tools";
import { hiddenNote } from "../lib/notes";
import { usePermissions } from "../providers";

export type ChatMessageMetadata = Omit<ServerMessageMetadata, "model"> & {
  model?: SupportedChatModelId | string;
};

type ChatTools = {
  [Name in keyof InferUITools<ToolContracts>]: {
    input: InferUITools<ToolContracts>[Name]["input"];
    output: unknown;
  };
};

export type Message = UIMessage<ChatMessageMetadata, never, ChatTools>;

/** Model calls per prompt before the agent pauses and asks to continue. */
export const MAX_AGENT_STEPS = 40;

export const INTERRUPTED_TOOL_ERROR = "Interrupted by the user";
export const DENIED_TOOL_ERROR =
  "The user denied this tool call. Wait for their instructions before trying again.";

/** Steps the model has taken on the current prompt. */
export function countAgentSteps(messages: readonly Message[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") {
    return 0;
  }
  return last.parts.filter((part) => part.type === "step-start").length;
}

type UseChatOptions = {
  sessionId: string;
  initialMessages: Message[];
  /** Machine and project facts for the system prompt; fixed per session. */
  context?: Promise<ProjectContext | undefined>;
};

export function useChat({
  sessionId,
  initialMessages,
  context,
}: UseChatOptions) {
  const { approve } = usePermissions();
  const approveRef = useRef(approve);
  approveRef.current = approve;
  const contextRef = useRef(context);
  contextRef.current = context;

  const transport = useMemo(() => {
    return new DefaultChatTransport<Message>({
      api: apiClient.chat.$url().toString(),
      headers() {
        const auth = getAuth();
        return auth ? { Authorization: `Bearer ${auth.token}` } : new Headers();
      },
      async prepareSendMessagesRequest({ messages }) {
        const message = messages[messages.length - 1];
        if (!message) {
          throw new Error("No message to send");
        }

        const metadata = messages.findLast(
          (m) => m.metadata?.mode && m.metadata?.model,
        )?.metadata;
        // The user's effort pick lives on their latest prompt.
        const effort = messages.findLast((m) => m.role === "user")?.metadata
          ?.effort;
        // Send the message before too: after a stopped or paused turn it holds
        // tool results the server has not seen yet.
        const requestMessages = messages.slice(-2);
        const projectContext = await contextRef.current?.catch(() => undefined);
        // Esc while waiting for the context: drop the request quietly.
        if (stoppedRef.current) {
          throw new DOMException("Stopped by the user", "AbortError");
        }

        return {
          body: {
            id: sessionId,
            messages: requestMessages,
            mode: message.metadata?.mode ?? metadata?.mode,
            model: message.metadata?.model ?? metadata?.model,
            ...(effort ? { effort } : {}),
            context: projectContext,
          },
        };
      },
    });
  }, [sessionId]);

  /** Local tools still running (or awaiting approval), so Esc can stop them. */
  const runningToolsRef = useRef(
    new Map<string, { tool: keyof ChatTools; controller: AbortController }>(),
  );
  const [runningTools, setRunningTools] = useState(0);
  /** Set by Esc or a denied tool: nothing is sent until the next prompt. */
  const stoppedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [compacting, setCompacting] = useState(false);
  const checkpointsRef = useRef(new CheckpointStore());
  /** Told to the model with the next prompt, e.g. after /undo. */
  const noteRef = useRef<string | null>(null);

  const chat = useAiChat<Message>({
    id: sessionId,
    messages: initialMessages,
    transport,
    onToolCall({ toolCall }) {
      const mode = chat.messages.at(-1)?.metadata?.mode ?? "BUILD";
      const tool = toolCall.toolName as keyof ChatTools;
      const controller = new AbortController();
      runningToolsRef.current.set(toolCall.toolCallId, { tool, controller });
      setRunningTools(runningToolsRef.current.size);

      const finish = (result: { output: unknown } | { errorText: string }) => {
        // Once stopped, the call already has its "interrupted" result.
        if (!runningToolsRef.current.delete(toolCall.toolCallId)) {
          return false;
        }
        setRunningTools(runningToolsRef.current.size);
        void ("output" in result
          ? chat.addToolOutput({
              tool,
              toolCallId: toolCall.toolCallId,
              output: result.output,
            })
          : chat.addToolOutput({
              tool,
              toolCallId: toolCall.toolCallId,
              state: "output-error",
              errorText: result.errorText,
            }));
        return true;
      };

      const run = async () => {
        // Read-only tools are allowed unless a deny rule names them.
        const allowed = await approveRef.current(
          toolCall.toolName,
          toolCall.input,
          controller.signal,
        );
        if (!allowed) {
          // A denial stops the whole run, like Esc.
          if (finish({ errorText: DENIED_TOOL_ERROR })) {
            void interruptRef.current();
          }
          return;
        }
        try {
          const output = await executeLocalTool(
            toolCall.toolName,
            toolCall.input,
            mode,
            { signal: controller.signal, checkpoints: checkpointsRef.current },
          );
          finish({ output });
        } catch (error) {
          finish({
            errorText: error instanceof Error ? error.message : String(error),
          });
        }
      };
      void run();
    },
    sendAutomaticallyWhen({ messages }) {
      if (stoppedRef.current || runningToolsRef.current.size > 0) {
        return false;
      }
      if (!lastAssistantMessageIsCompleteWithToolCalls({ messages })) {
        return false;
      }
      if (countAgentSteps(messages) >= MAX_AGENT_STEPS) {
        setPaused(true);
        return false;
      }
      return true;
    },
  });

  const chatRef = useRef(chat);
  chatRef.current = chat;

  /** Stop the reply and any running tools; nothing more is sent. */
  const interrupt = useCallback(async () => {
    stoppedRef.current = true;
    const running = [...runningToolsRef.current];
    runningToolsRef.current.clear();
    setRunningTools(0);
    for (const [toolCallId, { tool, controller }] of running) {
      controller.abort();
      void chatRef.current.addToolOutput({
        tool,
        toolCallId,
        state: "output-error",
        errorText: INTERRUPTED_TOOL_ERROR,
      });
    }
    await chatRef.current.stop();
  }, []);
  const interruptRef = useRef(interrupt);
  interruptRef.current = interrupt;

  const submit = (params: {
    userText: string;
    mode: ModeType;
    model: SupportedChatModelId;
    effort?: Effort;
  }) => {
    stoppedRef.current = false;
    setPaused(false);
    checkpointsRef.current.beginTurn();
    const note = noteRef.current;
    noteRef.current = null;
    return chat.sendMessage({
      parts: [
        { type: "text", text: params.userText },
        ...(note ? [{ type: "text" as const, text: hiddenNote(note) }] : []),
      ],
      metadata: {
        mode: params.mode,
        model: params.model,
        ...(params.effort ? { effort: params.effort } : {}),
      },
    });
  };

  /** Replaces the conversation with a summary, on the server and here. */
  const compact = useCallback(
    async (params: { model: SupportedChatModelId; effort?: Effort }) => {
      setCompacting(true);
      try {
        const res = await apiClient.chat.compact.$post({
          json: { id: sessionId, model: params.model, effort: params.effort },
        });
        if (!res.ok) {
          throw new Error(await getErrorMessage(res));
        }
        const { messages } = (await res.json()) as { messages: Message[] };
        chatRef.current.setMessages(messages);
      } finally {
        setCompacting(false);
      }
    },
    [sessionId],
  );

  /** Restores files the last turn changed and tells the model next time. */
  const undo = useCallback(async () => {
    const restored = await checkpointsRef.current.undo();
    if (restored.length > 0) {
      noteRef.current = `The user undid your file changes from the previous turn, restoring: ${restored.join(", ")}. Those files are back to how they were before that turn.`;
    }
    return restored;
  }, []);

  const streaming = chat.status === "streaming" || chat.status === "submitted";

  return {
    messages: chat.messages,
    status: chat.status,
    /** A reply is streaming, the agent's tools are running, or compacting. */
    busy: streaming || runningTools > 0 || compacting,
    compacting,
    /** The agent hit MAX_AGENT_STEPS; the next prompt resumes it. */
    paused,
    error: chat.error,
    submit,
    interrupt,
    compact,
    undo,
  };
}
