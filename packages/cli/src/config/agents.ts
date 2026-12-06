import type { ThemeColors } from "../theme";

export type AgentMode = {
  id: string;
  /** Shown in the status bar and prompt history. */
  label: string;
  description: string;
  /** Theme color that marks this mode (prompt accent, status bar). */
  colorKey: keyof ThemeColors;
};

export const AGENT_MODES: readonly AgentMode[] = [
  {
    id: "build",
    label: "Build",
    description: "Edits files and runs commands",
    colorKey: "primary",
  },
  {
    id: "plan",
    label: "Plan",
    description: "Read-only: explores the code and proposes a plan",
    colorKey: "planMode",
  },
];

export const DEFAULT_AGENT_MODE = AGENT_MODES[0]!;

export function findAgentMode(id: string | undefined): AgentMode | undefined {
  return AGENT_MODES.find((mode) => mode.id === id);
}

/** The mode after `current`, wrapping around (used by Tab). */
export function nextAgentMode(current: AgentMode): AgentMode {
  const index = AGENT_MODES.findIndex((mode) => mode.id === current.id);
  return AGENT_MODES[(index + 1) % AGENT_MODES.length]!;
}
