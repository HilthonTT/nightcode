import { modeSchema, SUPPORTED_CHAT_MODELS } from "@nightcode/shared";
import { useEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { UserMessage } from "../components/messages";
import { SessionShell } from "../components/session-shell";
import { agentModeOf } from "../config/agents";
import { apiClient } from "../lib/api-client";
import { getErrorMessage } from "../lib/http-errors";
import { useToast } from "../providers";
import type { SessionState } from "./session";

const modelIdSchema = z.enum(SUPPORTED_CHAT_MODELS.map((model) => model.id));

const newSessionStateSchema = z.object({
  message: z.string(),
  mode: modeSchema,
  model: modelIdSchema,
});

/** What Home passes here: the first prompt and how to send it. */
export type NewSessionState = z.infer<typeof newSessionStateSchema>;

/**
 * Creates a session on the server for the first prompt, then hands over to
 * the session screen. Goes home again if that fails.
 */
export function NewSession() {
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const startedRef = useRef(false);

  const state = useMemo(() => {
    const parsed = newSessionStateSchema.safeParse(location.state);
    return parsed.success ? parsed.data : null;
  }, [location.state]);

  // Opened without a prompt (shouldn't happen): nothing to do here.
  useEffect(() => {
    if (!state) {
      navigate("/", { replace: true });
    }
  }, [state, navigate]);

  useEffect(() => {
    if (!state || startedRef.current) {
      return;
    }
    startedRef.current = true;

    let ignore = false;
    const create = async () => {
      try {
        const res = await apiClient.sessions.$post({
          json: { title: state.message.slice(0, 100) },
        });
        if (ignore) {
          return;
        }
        if (!res.ok) {
          throw new Error(await getErrorMessage(res));
        }
        const session = await res.json();
        const next: SessionState = { session, initialPrompt: state };
        navigate(`/sessions/${session.id}`, { replace: true, state: next });
      } catch (error) {
        if (ignore) {
          return;
        }
        toast.show({
          variant: "error",
          message:
            error instanceof Error ? error.message : "Failed to create session",
        });
        navigate("/", { replace: true });
      }
    };
    void create();
    return () => {
      ignore = true;
    };
  }, [state, navigate, toast]);

  if (!state) {
    return null;
  }

  return (
    <SessionShell onSubmit={() => {}} inputDisabled busy>
      <box flexDirection="column" flexGrow={1} paddingX={2} paddingY={1}>
        <UserMessage text={state.message} agent={agentModeOf(state.mode)} />
      </box>
    </SessionShell>
  );
}
