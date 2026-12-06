import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SUPPORTED_CHAT_MODELS } from "@nightcode/shared";
import {
  COMMANDS,
  filterCommands,
  findExactCommand,
  getCommandQuery,
  matchCommands,
} from "../src/commands";
import { formatToolName } from "../src/components/messages/bot-message";
import {
  AGENT_MODES,
  agentModeOf,
  findAgentMode,
  nextAgentMode,
} from "../src/config/agents";
import { DEFAULT_MODEL, MODELS, modelLabel } from "../src/config/models";
import { clampIndex } from "../src/lib/list-navigation";
import {
  applyMention,
  findActiveMention,
  getMentionCandidates,
} from "../src/lib/mentions";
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

  test("every model the server supports can be picked", () => {
    expect(MODELS.map((m) => m.id)).toEqual(
      SUPPORTED_CHAT_MODELS.map((m) => m.id),
    );
    expect(modelLabel("claude-haiku-5-5")).toBe("haiku-5-5");
    expect(modelLabel("retired-model")).toBe("retired-model");
  });

  test("agent modes match the server's ids, case-insensitively", () => {
    expect(AGENT_MODES.map((m) => m.id)).toEqual(["BUILD", "PLAN"]);
    expect(findAgentMode("plan")?.label).toBe("Plan");
    expect(agentModeOf(undefined).label).toBe("Build");
  });

  test("tool names read as words", () => {
    expect(formatToolName("readFile")).toBe("Read file");
    expect(formatToolName("bash")).toBe("Bash");
  });
});

describe("findActiveMention", () => {
  test("finds the mention under the cursor", () => {
    expect(findActiveMention("see @src/ap", 11)).toEqual({
      start: 4,
      end: 11,
      query: "src/ap",
    });
    expect(findActiveMention("@", 1)).toEqual({ start: 0, end: 1, query: "" });
  });

  test("ignores email addresses and a cursor outside the mention", () => {
    expect(findActiveMention("mail me@example.com", 19)).toBeNull();
    expect(findActiveMention("@src and more", 13)).toBeNull();
    expect(findActiveMention("no mention", 5)).toBeNull();
  });
});

describe("applyMention", () => {
  test("files get a trailing space, folders keep the cursor inside", () => {
    const mention = { start: 4, end: 7, query: "RE" };
    expect(
      applyMention("see @RE", mention, { path: "README.md", kind: "file" }),
    ).toEqual({ text: "see @README.md ", cursor: 15 });
    expect(
      applyMention(
        "see @sr later",
        { start: 4, end: 7, query: "sr" },
        {
          path: "src/",
          kind: "directory",
        },
      ),
    ).toEqual({ text: "see @src/ later", cursor: 9 });
  });
});

describe("getMentionCandidates", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "nightcode-candidates-"));
    mkdirSync(join(root, "src", "components"), { recursive: true });
    mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
    writeFileSync(join(root, "src", "app.tsx"), "");
    writeFileSync(join(root, "src", "components", "button.tsx"), "");
    writeFileSync(join(root, "node_modules", "pkg", "button.js"), "");
    writeFileSync(join(root, ".env"), "");
    writeFileSync(join(root, "README.md"), "");
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test("lists a directory with folders first, hiding dotfiles", async () => {
    expect(await getMentionCandidates("", root)).toEqual([
      { path: "node_modules/", kind: "directory" },
      { path: "src/", kind: "directory" },
      { path: "README.md", kind: "file" },
    ]);
    expect(await getMentionCandidates(".e", root)).toEqual([
      { path: ".env", kind: "file" },
    ]);
  });

  test("completes inside a folder", async () => {
    expect(await getMentionCandidates("src/c", root)).toEqual([
      { path: "src/components/", kind: "directory" },
    ]);
  });

  test("falls back to a recursive search, skipping node_modules", async () => {
    expect(await getMentionCandidates("butt", root)).toEqual([
      { path: "src/components/button.tsx", kind: "file" },
    ]);
  });

  test("never leaves the project", async () => {
    expect(await getMentionCandidates("../", root)).toEqual([]);
    expect(await getMentionCandidates("/etc", root)).toEqual([]);
  });
});

describe("displayPath", () => {
  test("shortens the home directory and uses forward slashes", () => {
    expect(displayPath("/home/ana/code/app", "/home/ana")).toBe("~/code/app");
    expect(displayPath("/home/ana", "/home/ana")).toBe("~");
    expect(displayPath("/home/anabel/x", "/home/ana")).toBe("/home/anabel/x");
  });
});
