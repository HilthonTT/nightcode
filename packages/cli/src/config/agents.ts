import { Mode, type ModeType } from "@nightcode/shared";
import type { ThemeColors } from "../theme";

export type AgentMode = {
  /** The mode sent to the server with each prompt. */
  id: ModeType;
  /** Shown in the status bar and on messages. */
  label: string;
  description: string;
  /** Theme color that marks this mode (prompt accent, status bar). */
  colorKey: keyof ThemeColors;
};

export const AGENT_MODES: readonly AgentMode[] = [
  {
    id: Mode.BUILD,
    label: "Build",
    description: "Edits files and runs commands",
    colorKey: "primary",
  },
  {
    id: Mode.PLAN,
    label: "Plan",
    description: "Read-only: explores the code and proposes a plan",
    colorKey: "planMode",
  },
];

export const DEFAULT_AGENT_MODE = AGENT_MODES[0]!;

/** Looks a mode up by id, ignoring case (older preferences stored "build"). */
export function findAgentMode(id: string | undefined): AgentMode | undefined {
  const needle = id?.toUpperCase();
  return AGENT_MODES.find((mode) => mode.id === needle);
}

/** Mode for an id from the server, falling back to Build. */
export function agentModeOf(id: string | undefined): AgentMode {
  return findAgentMode(id) ?? DEFAULT_AGENT_MODE;
}

/** The mode after `current`, wrapping around (used by Tab). */
export function nextAgentMode(current: AgentMode): AgentMode {
  const index = AGENT_MODES.findIndex((mode) => mode.id === current.id);
  return AGENT_MODES[(index + 1) % AGENT_MODES.length]!;
}
