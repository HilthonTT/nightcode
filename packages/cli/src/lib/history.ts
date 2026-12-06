import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

/** Prompts the user sent, oldest first, for ↑/↓ recall. */
export type HistoryStore = {
  load: () => readonly string[];
  add: (prompt: string) => void;
};

export const MAX_HISTORY = 200;

export const DEFAULT_HISTORY_PATH = join(
  homedir(),
  ".nightcode",
  "history.json",
);

/** Appends unless it repeats the last entry; keeps the newest MAX_HISTORY. */
export function appendHistory(history: readonly string[], prompt: string) {
  const text = prompt.trim();
  if (!text || history.at(-1) === text) {
    return history;
  }
  return [...history, text].slice(-MAX_HISTORY);
}

export function createFileHistoryStore(
  path: string = DEFAULT_HISTORY_PATH,
): HistoryStore {
  const read = (): string[] => {
    try {
      const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
      return Array.isArray(parsed)
        ? parsed.filter((entry): entry is string => typeof entry === "string")
        : [];
    } catch {
      return [];
    }
  };
  return {
    load: read,
    add: (prompt) => {
      try {
        const next = appendHistory(read(), prompt);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(next), "utf-8");
      } catch {
        // History is a convenience; never fail a prompt over it.
      }
    },
  };
}

export function createMemoryHistoryStore(
  initial: readonly string[] = [],
): HistoryStore {
  let history = [...initial];
  return {
    load: () => history,
    add: (prompt) => {
      history = [...appendHistory(history, prompt)];
    },
  };
}
