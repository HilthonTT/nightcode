import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COMMANDS,
  filterCommands,
  findExactCommand,
  getCommandQuery,
  matchCommands,
} from "../src/commands";
import { AGENT_MODES, nextAgentMode } from "../src/config/agents";
import { DEFAULT_MODEL } from "../src/config/models";
import { clampIndex } from "../src/lib/list-navigation";
import { displayPath } from "../src/lib/paths";
import {
  createFilePreferencesStore,
  createMemoryPreferencesStore,
  parsePreferences,
} from "../src/lib/preferences";
import { DEFAULT_THEME, findTheme, THEMES } from "../src/theme";

describe("getCommandQuery", () => {
  test("returns the text after the slash while typing a name", () => {
    expect(getCommandQuery("/")).toBe("");
    expect(getCommandQuery("/the")).toBe("the");
  });

  test("returns null for plain text or once arguments start", () => {
    expect(getCommandQuery("hello")).toBeNull();
    expect(getCommandQuery("/theme ")).toBeNull();
    expect(getCommandQuery("/a\nb")).toBeNull();
  });
});

describe("filterCommands", () => {
  test("returns everything for an empty query", () => {
    expect(filterCommands(COMMANDS, "")).toEqual(COMMANDS);
  });

  test("matches name prefixes case-insensitively", () => {
    expect(filterCommands(COMMANDS, "LO").map((c) => c.name)).toEqual([
      "login",
      "logout",
    ]);
  });
});

describe("findExactCommand", () => {
  test("finds a typed command, ignoring trailing text", () => {
    expect(findExactCommand(COMMANDS, "/theme")?.name).toBe("theme");
    expect(findExactCommand(COMMANDS, "  /Theme  ")?.name).toBe("theme");
    expect(findExactCommand(COMMANDS, "/new please")?.name).toBe("new");
  });

  test("ignores partial names and plain text", () => {
    expect(findExactCommand(COMMANDS, "/the")).toBeUndefined();
    expect(findExactCommand(COMMANDS, "theme")).toBeUndefined();
  });
});

describe("clampIndex", () => {
  test("keeps the index inside the list", () => {
    expect(clampIndex(-1, 5)).toBe(0);
    expect(clampIndex(7, 5)).toBe(4);
    expect(clampIndex(2, 5)).toBe(2);
    expect(clampIndex(3, 0)).toBe(0);
  });
});

describe("themes", () => {
  test("names are unique", () => {
    const names = THEMES.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
  });

  test("every color is a 6-digit hex value", () => {
    for (const theme of THEMES) {
      for (const [key, value] of Object.entries(theme.colors)) {
        expect(`${theme.name}.${key}=${value}`).toMatch(/=#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  test("default theme and lookup", () => {
    expect(DEFAULT_THEME.name).toBe("Nightfox");
    expect(findTheme("Nord")?.name).toBe("Nord");
    expect(findTheme("missing")).toBeUndefined();
    expect(findTheme(undefined)).toBeUndefined();
  });
});

describe("file preferences store", () => {
  let dir: string;
  let path: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "nightcode-prefs-"));
    path = join(dir, "nested", "preferences.json");
  });

  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  test("returns defaults when the file is missing or corrupt", () => {
    const store = createFilePreferencesStore(path);
    expect(store.load()).toEqual({});

    const corrupt = join(dir, "corrupt.json");
    writeFileSync(corrupt, "{not json");
    expect(createFilePreferencesStore(corrupt).load()).toEqual({});
  });

  test("creates the folder and merges updates with unknown keys", () => {
    const store = createFilePreferencesStore(path);
    store.update({ themeName: "Nord" });
    expect(store.load()).toEqual({ themeName: "Nord" });

    writeFileSync(path, JSON.stringify({ themeName: "Nord", other: 1 }));
    store.update({ themeName: "Dracula" });
    expect(JSON.parse(readFileSync(path, "utf-8"))).toEqual({
      themeName: "Dracula",
      other: 1,
    });
  });

  test("drops values with the wrong type", () => {
    const file = join(dir, "typed.json");
    writeFileSync(file, JSON.stringify({ themeName: 42, other: true }));
    expect(createFilePreferencesStore(file).load()).toEqual({});
  });

  test("memory store keeps state in memory", () => {
    const store = createMemoryPreferencesStore({ themeName: "Nord" });
    store.update({ themeName: "Dracula" });
    expect(store.load()).toEqual({ themeName: "Dracula" });
  });
});

describe("parsePreferences", () => {
  test("keeps known keys with the right type only", () => {
    expect(parsePreferences({ themeName: "Nord", extra: 1 })).toEqual({
      themeName: "Nord",
    });
    expect(parsePreferences({ themeName: null })).toEqual({});
    expect(
      parsePreferences({ agentMode: "plan", modelId: "claude-haiku-5-5" }),
    ).toEqual({ agentMode: "plan", modelId: "claude-haiku-5-5" });
    expect(parsePreferences([])).toEqual({});
    expect(parsePreferences("Nord")).toEqual({});
    expect(parsePreferences(null)).toEqual({});
  });
});

describe("matchCommands", () => {
  test("ranks name prefix, then name substring, then description", () => {
    const names = (q: string) =>
      matchCommands(COMMANDS, q).map((m) => m.command.name);
    expect(names("ag")).toEqual(["agents", "usage"]);
    expect(names("billing")).toEqual(["usage"]);
    // Short queries do not search descriptions.
    expect(names("mo")).toEqual(["models"]);
  });

  test("reports where the query sits in the name", () => {
    const [match] = matchCommands(COMMANDS, "eme");
    expect(match?.command.name).toBe("theme");
    expect(match?.nameMatch).toEqual({ start: 2, end: 5 });
  });
});

describe("config", () => {
  test("Tab order cycles through every agent mode", () => {
    let mode = AGENT_MODES[0]!;
    for (let i = 0; i < AGENT_MODES.length; i++) {
      mode = nextAgentMode(mode);
    }
    expect(mode).toBe(AGENT_MODES[0]!);
  });

  test("the default model is Opus 5.5", () => {
    expect(DEFAULT_MODEL.id).toBe("claude-opus-5-5");
    expect(DEFAULT_MODEL.label).toBe("opus-5-5");
  });
});

describe("displayPath", () => {
  test("shortens the home directory and uses forward slashes", () => {
    expect(displayPath("/home/ana/code/app", "/home/ana")).toBe("~/code/app");
    expect(displayPath("/home/ana", "/home/ana")).toBe("~");
    expect(displayPath("/home/anabel/x", "/home/ana")).toBe("/home/anabel/x");
  });
});
