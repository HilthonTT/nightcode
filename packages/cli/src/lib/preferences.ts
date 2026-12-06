import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type Preferences = {
  themeName?: string;
};

export type PreferencesStore = {
  load: () => Preferences;
  update: (patch: Partial<Preferences>) => void;
};

export const DEFAULT_PREFERENCES_PATH = join(
  homedir(),
  ".nightcode",
  "preferences.json",
);

function readPreferences(path: string): Preferences {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Preferences)
      : {};
  } catch {
    // Missing or corrupt file: fall back to defaults.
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
    load: () => readPreferences(path),
    update: (patch) => {
      try {
        const next = { ...readPreferences(path), ...patch };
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
