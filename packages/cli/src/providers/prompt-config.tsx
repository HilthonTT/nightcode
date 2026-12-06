import { type Effort, effortSchema, resolveEffort } from "@nightcode/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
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

/** The agent mode and model the next prompt is sent with. */
export type PromptConfigContextValue = {
  agent: AgentMode;
  model: Model;
  setAgent: (agent: AgentMode) => void;
  cycleAgent: () => void;
  setModel: (model: Model) => void;
  /** The user's pick; undefined means the model's default. */
  effort: Effort | undefined;
  /** What will actually be sent for the current model, if it takes effort. */
  effectiveEffort: Effort | undefined;
  setEffort: (effort: Effort | undefined) => void;
};

const PromptConfigContext = createContext<PromptConfigContextValue | null>(
  null,
);

type PromptConfigProviderProps = {
  children: ReactNode;
  preferences: PreferencesStore;
};

/** Holds mode and model, restoring and saving them via preferences. */
export function PromptConfigProvider({
  children,
  preferences,
}: PromptConfigProviderProps) {
  const [initial] = useState(() => preferences.load());
  const [agent, setAgentState] = useState(
    () => findAgentMode(initial.agentMode) ?? DEFAULT_AGENT_MODE,
  );
  const [model, setModelState] = useState(
    () => findModel(initial.modelId) ?? DEFAULT_MODEL,
  );

  const [effort, setEffortState] = useState<Effort | undefined>(() => {
    const parsed = effortSchema.safeParse(initial.effort);
    return parsed.success ? parsed.data : undefined;
  });

  const setEffort = useCallback(
    (next: Effort | undefined) => {
      setEffortState(next);
      // An empty string clears the saved pick.
      preferences.update({ effort: next ?? "" });
    },
    [preferences],
  );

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

  const value = useMemo<PromptConfigContextValue>(
    () => ({
      agent,
      model,
      setAgent,
      cycleAgent,
      setModel,
      effort,
      effectiveEffort: resolveEffort(model.id, effort),
      setEffort,
    }),
    [agent, model, setAgent, cycleAgent, setModel, effort, setEffort],
  );

  return (
    <PromptConfigContext.Provider value={value}>
      {children}
    </PromptConfigContext.Provider>
  );
}

export function usePromptConfig(): PromptConfigContextValue {
  const value = useContext(PromptConfigContext);
  if (!value) {
    throw new Error(
      "usePromptConfig must be used within a PromptConfigProvider",
    );
  }
  return value;
}
