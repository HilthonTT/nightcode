import {
  findSupportedChatModel,
  type ModeType,
  type SupportedChatModelId,
} from "@nightcode/shared";
import type { InferResponseType } from "hono/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { z } from "zod";
import { Notice } from "../components/messages";
import { SessionShell } from "../components/session-shell";
import { Transcript } from "../components/transcript";
import { MAX_AGENT_STEPS, type Message, useChat } from "../hooks/use-chat";
import { apiClient } from "../lib/api-client";
import { getErrorMessage } from "../lib/http-errors";
import { collectProjectContext } from "../lib/project-context";
import { AUTO_COMPACT_AT, formatUsage, sessionUsage } from "../lib/usage";
import {
  Layer,
  type SessionActions,
  useApp,
  useLayerKeys,
  usePromptConfig,
  useProvideSessionActions,
  useToast,
} from "../providers";

export type SessionData = InferResponseType<
  (typeof apiClient.sessions)[":id"]["$get"],
  200
>;

type InitialPrompt = {
  message: string;
  mode: ModeType;
  model: SupportedChatModelId;
};

/** Passed by NewSession so the session needn't be fetched again. */
export type SessionState = {
  session: SessionData;
  initialPrompt?: InitialPrompt;
};

const sessionStateSchema = z.object({
  session: z.custom<SessionData>(
    (value) => value !== null && typeof value === "object" && "id" in value,
  ),
  initialPrompt: z.custom<InitialPrompt>().optional(),
});

/** Loads a session (or takes it from navigation state) and shows the chat. */
export function Session() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const prefetched = useMemo(() => {
    const parsed = sessionStateSchema.safeParse(location.state);
    return parsed.success ? parsed.data : null;
  }, [location.state]);

  const [session, setSession] = useState<SessionData | null>(
    prefetched?.session ?? null,
  );

  useEffect(() => {
    if (prefetched?.session) {
      setSession(prefetched.session);
      return;
    }
    setSession(null);
    if (!id) {
      return;
    }

    let ignore = false;
    const load = async () => {
      try {
        const res = await apiClient.sessions[":id"].$get({ param: { id } });
        if (ignore) {
          return;
        }
        if (!res.ok) {
          throw new Error(await getErrorMessage(res));
        }
        setSession(await res.json());
      } catch (error) {
        if (ignore) {
          return;
        }
        toast.show({
          variant: "error",
          message:
            error instanceof Error ? error.message : "Failed to load session",
        });
        navigate("/", { replace: true });
      }
    };
    void load();
    return () => {
      ignore = true;
    };
  }, [id, prefetched, toast, navigate]);

  if (!session) {
    return <SessionShell onSubmit={() => {}} inputDisabled busy />;
  }

  return (
    <SessionChat
      key={session.id}
      session={session}
      initialPrompt={prefetched?.initialPrompt}
    />
  );
}

type SessionChatProps = {
  session: SessionData;
  initialPrompt?: InitialPrompt;
};

function SessionChat({ session, initialPrompt }: SessionChatProps) {
  const [initialMessages] = useState(
    () => session.messages as unknown as Message[],
  );
  const { agent, model, effort } = usePromptConfig();
  const { onPrompt, root } = useApp();
  // Captured once so the system prompt (and its cache) stays the same.
  const [context] = useState(() =>
    collectProjectContext(root).catch(() => undefined),
  );
  const toast = useToast();
  const chat = useChat({
    sessionId: session.id,
    initialMessages,
    context,
  });
  const { messages, busy, paused, submit, interrupt, error } = chat;
  const submittedInitialRef = useRef(false);

  const contextWindow = findSupportedChatModel(model.id)?.contextWindow ?? 0;
  const usage = sessionUsage(messages, contextWindow);

  // Stop the pending reply and tools when leaving this session.
  useEffect(
    () => () => {
      void interrupt();
    },
    [interrupt],
  );

  // Esc stops a reply, even before its first chunk arrives.
  useLayerKeys(Layer.Base, (key) => {
    if (key.name !== "escape" || !busy) {
      return false;
    }
    void interrupt();
    return true;
  });

  const { compact, undo } = chat;
  const latest = useRef({ model, effort, busy });
  latest.current = { model, effort, busy };
  const actions = useMemo<SessionActions>(
    () => ({
      compact: async () => {
        if (latest.current.busy) {
          throw new Error("Wait for the reply to finish first");
        }
        await compact({
          model: latest.current.model.id,
          effort: latest.current.effort,
        });
      },
      undo,
    }),
    [compact, undo],
  );
  useProvideSessionActions(actions);

  useEffect(() => {
    if (!initialPrompt || submittedInitialRef.current) {
      return;
    }
    submittedInitialRef.current = true;
    void submit({
      userText: initialPrompt.message,
      mode: initialPrompt.mode,
      model: initialPrompt.model,
      effort,
    });
  }, [initialPrompt, submit, effort]);

  const send = async (text: string) => {
    // Make room first when the context is nearly full.
    if (usage.contextShare >= AUTO_COMPACT_AT) {
      toast.show({ message: "Context is nearly full; compacting first..." });
      try {
        await compact({ model: model.id, effort });
      } catch (error) {
        toast.show({
          variant: "error",
          message: `Could not compact: ${
            error instanceof Error ? error.message : String(error)
          }`,
        });
      }
    }
    await submit({ userText: text, mode: agent.id, model: model.id, effort });
  };

  const handleSubmit = (text: string) => {
    if (busy) {
      toast.show({ message: "Wait for the reply, or press esc to stop it" });
      return false;
    }
    onPrompt(text);
    void send(text);
  };

  return (
    <SessionShell
      onSubmit={handleSubmit}
      busy={busy}
      busyLabel={chat.compacting ? "Compacting" : undefined}
      interruptible={busy && !chat.compacting}
      status={formatUsage(usage) ?? undefined}
    >
      <Transcript messages={messages} error={error?.message}>
        {paused && !busy && (
          <Notice>
            Paused after {MAX_AGENT_STEPS} steps. Send a message to continue.
          </Notice>
        )}
      </Transcript>
    </SessionShell>
  );
}
