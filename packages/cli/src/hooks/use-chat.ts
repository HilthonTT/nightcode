import { useChat as useAiChat } from "@ai-sdk/react";
import type {
  ModeType,
  SupportedChatModelId,
  ToolContracts,
} from "@nightcode/shared";
import {
  DefaultChatTransport,
  type InferUITools,
  type LanguageModelUsage,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import { useCallback, useMemo, useRef, useState } from "react";
import { apiClient } from "../lib/api-client";
import { getAuth } from "../lib/auth";
import { executeLocalTool } from "../lib/local-tools";

export type ChatMessageMetadata = {
  mode?: ModeType;
  model?: SupportedChatModelId | string;
  durationMs?: number;
  usage?: LanguageModelUsage;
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

/** Steps the model has taken on the current prompt. */
export function countAgentSteps(messages: readonly Message[]) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") {
    return 0;
  }
  return last.parts.filter((part) => part.type === "step-start").length;
}

export function useChat(sessionId: string, initialMessages: Message[]) {
  const transport = useMemo(() => {
    return new DefaultChatTransport<Message>({
      api: apiClient.chat.$url().toString(),
      headers() {
        const auth = getAuth();
        return auth ? { Authorization: `Bearer ${auth.token}` } : new Headers();
      },
      prepareSendMessagesRequest({ messages }) {
        const message = messages[messages.length - 1];
        if (!message) {
          throw new Error("No message to send");
        }

        const metadata = messages.findLast(
          (m) => m.metadata?.mode && m.metadata?.model,
        )?.metadata;
        // Send the message before too: after a stopped or paused turn it holds
        // tool results the server has not seen yet.
        const requestMessages = messages.slice(-2);

        return {
          body: {
            id: sessionId,
            messages: requestMessages,
            mode: message.metadata?.mode ?? metadata?.mode,
            model: message.metadata?.model ?? metadata?.model,
          },
        };
      },
    });
  }, [sessionId]);

  /** Local tools still running, so Esc can stop them. */
  const runningToolsRef = useRef(
    new Map<string, { tool: keyof ChatTools; controller: AbortController }>(),
  );
  const [runningTools, setRunningTools] = useState(0);
  /** Set by Esc: nothing is sent automatically until the next prompt. */
  const stoppedRef = useRef(false);
  const [paused, setPaused] = useState(false);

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
          return;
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
      };

      void executeLocalTool(toolCall.toolName, toolCall.input, mode, {
        signal: controller.signal,
      })
        .then((output) => finish({ output }))
        .catch((error) =>
          finish({
            errorText: error instanceof Error ? error.message : String(error),
          }),
        );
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

  const submit = (params: {
    userText: string;
    mode: ModeType;
    model: SupportedChatModelId;
  }) => {
    stoppedRef.current = false;
    setPaused(false);
    return chat.sendMessage({
      text: params.userText,
      metadata: {
        mode: params.mode,
        model: params.model,
      },
    });
  };

  const streaming = chat.status === "streaming" || chat.status === "submitted";

  return {
    messages: chat.messages,
    status: chat.status,
    /** A reply is streaming or the agent's tools are running. */
    busy: streaming || runningTools > 0,
    /** The agent hit MAX_AGENT_STEPS; the next prompt resumes it. */
    paused,
    error: chat.error,
    submit,
    interrupt,
  };
}
