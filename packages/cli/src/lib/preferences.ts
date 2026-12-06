import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type Preferences = {
  themeName?: string;
  /** Id of the selected agent mode (see config/agents). */
  agentMode?: string;
  /** Id of the selected model (see config/models). */
  modelId?: string;
  /** Picked effort level; unset means the model's default. */
  effort?: string;
};

const STRING_KEYS = ["themeName", "agentMode", "modelId", "effort"] as const;

export type PreferencesStore = {
  load: () => Preferences;
  update: (patch: Partial<Preferences>) => void;
};

export const DEFAULT_PREFERENCES_PATH = join(
  homedir(),
  ".nightcode",
  "preferences.json",
);

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Keep only known keys with the right type, so a hand-edited file
 * (e.g. `"themeName": 42`) can never reach the app as a bad value.
 */
export function parsePreferences(value: unknown): Preferences {
  if (!isObject(value)) {
    return {};
  }
  const preferences: Preferences = {};
  for (const key of STRING_KEYS) {
    const entry = value[key];
    if (typeof entry === "string") {
      preferences[key] = entry;
    }
  }
  return preferences;
}

/** The raw file contents, unknown keys included; `{}` if missing or corrupt. */
function readRaw(path: string): JsonObject {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * File-backed preferences. `update` merges into what is on disk so unrelated
 * keys written by other features are never clobbered.
 */
export function createFilePreferencesStore(
  path: string = DEFAULT_PREFERENCES_PATH,
): PreferencesStore {
  return {
    load: () => parsePreferences(readRaw(path)),
    update: (patch) => {
      try {
        // Merge into the raw file so keys this version does not know survive.
        const next = { ...readRaw(path), ...patch };
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(next, null, 2), "utf-8");
      } catch {
        // A failed write must not break the running session.
      }
    },
  };
}

/** In-memory store, used by tests and screenshot rendering. */
export function createMemoryPreferencesStore(
  initial: Preferences = {},
): PreferencesStore {
  let state = { ...initial };
  return {
    load: () => ({ ...state }),
    update: (patch) => {
      state = { ...state, ...patch };
    },
  };
}
