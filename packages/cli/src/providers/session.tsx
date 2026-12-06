import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type AgentMode,
  DEFAULT_AGENT_MODE,
  findAgentMode,
  nextAgentMode,
} from "../config/agents";
import { DEFAULT_MODEL, findModel, type Model } from "../config/models";
import type { PreferencesStore } from "../lib/preferences";

export type SessionMessage =
  | {
      id: number;
      kind: "prompt";
      text: string;
      /** Mode and model the prompt was sent with. */
      agent: AgentMode;
      model: Model;
    }
  | { id: number; kind: "notice"; text: string };

export type SessionContextValue = {
  messages: readonly SessionMessage[];
  agent: AgentMode;
  model: Model;
  /** Record a prompt the user sent. */
  addPrompt: (text: string) => void;
  /** Start over with an empty conversation. */
  clear: () => void;
  setAgent: (agent: AgentMode) => void;
  cycleAgent: () => void;
  setModel: (model: Model) => void;
};

/** Shown once per conversation until an agent backend exists. */
export const NO_AGENT_NOTICE =
  "No agent is connected yet, so prompts are recorded but not answered.";

const SessionContext = createContext<SessionContextValue | null>(null);

type SessionProviderProps = {
  children: ReactNode;
  preferences: PreferencesStore;
};

export function SessionProvider({
  children,
  preferences,
}: SessionProviderProps) {
  const [initial] = useState(() => preferences.load());
  const [agent, setAgentState] = useState(
    () => findAgentMode(initial.agentMode) ?? DEFAULT_AGENT_MODE,
  );
  const [model, setModelState] = useState(
    () => findModel(initial.modelId) ?? DEFAULT_MODEL,
  );
  const [messages, setMessages] = useState<readonly SessionMessage[]>([]);
  const nextId = useRef(1);

  const setAgent = useCallback(
    (next: AgentMode) => {
      setAgentState(next);
      preferences.update({ agentMode: next.id });
    },
    [preferences],
  );

  const cycleAgent = useCallback(
    () => setAgent(nextAgentMode(agent)),
    [agent, setAgent],
  );

  const setModel = useCallback(
    (next: Model) => {
      setModelState(next);
      preferences.update({ modelId: next.id });
    },
    [preferences],
  );

  const addPrompt = useCallback(
    (text: string) => {
      setMessages((prev) => {
        const prompt: SessionMessage = {
          id: nextId.current++,
          kind: "prompt",
          text,
          agent,
          model,
        };
        const hasNotice = prev.some((message) => message.kind === "notice");
        return hasNotice
          ? [...prev, prompt]
          : [
              ...prev,
              prompt,
              { id: nextId.current++, kind: "notice", text: NO_AGENT_NOTICE },
            ];
      });
    },
    [agent, model],
  );

  const clear = useCallback(() => setMessages([]), []);

  const value = useMemo<SessionContextValue>(
    () => ({
      messages,
      agent,
      model,
      addPrompt,
      clear,
      setAgent,
      cycleAgent,
      setModel,
    }),
    [messages, agent, model, addPrompt, clear, setAgent, cycleAgent, setModel],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) {
    throw new Error("useSession must be used within a SessionProvider");
  }
  return value;
}
