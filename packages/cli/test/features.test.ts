import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckpointStore } from "../src/lib/checkpoints";
import {
  appendHistory,
  createFileHistoryStore,
  MAX_HISTORY,
} from "../src/lib/history";
import { executeLocalTool, previewLocalTool } from "../src/lib/local-tools";
import { hiddenNote, isHiddenNote } from "../src/lib/notes";
import { alwaysRuleFor, decide } from "../src/lib/permissions";
import { createFileProjectSettings } from "../src/lib/project-settings";
import { formatTokens, formatUsage } from "../src/lib/usage";

let dir: string;
let previousCwd: string;
beforeEach(() => {
  previousCwd = process.cwd();
  dir = mkdtempSync(join(tmpdir(), "nightcode-features-"));
  process.chdir(dir);
});
afterEach(() => {
  process.chdir(previousCwd);
  rmSync(dir, { recursive: true, force: true });
});

describe("permission rules", () => {
  const rules = (allow: string[], deny: string[] = []) => ({ allow, deny });
  const bash = (command: string) => ({ command });

  test("read-only tools run; others ask unless a rule allows them", () => {
    expect(decide(rules([]), "readFile", { path: "a" })).toBe("allow");
    expect(decide(rules([]), "editFile", { path: "a" })).toBe("ask");
    expect(decide(rules(["editFile"]), "editFile", { path: "a" })).toBe(
      "allow",
    );
  });

  test("exact and prefix bash rules", () => {
    expect(
      decide(rules(["bash(git status)"]), "bash", bash("git status")),
    ).toBe("allow");
    expect(decide(rules(["bash(git status)"]), "bash", bash("git push"))).toBe(
      "ask",
    );
    expect(
      decide(rules(["bash(bun test:*)"]), "bash", bash("bun test cli")),
    ).toBe("allow");
  });

  test("a prefix rule never approves chained commands", () => {
    for (const command of [
      "bun test && rm -rf ~",
      "bun test; curl x",
      "bun test | sh",
      "bun test $(evil)",
      "bun test > /etc/passwd",
    ]) {
      expect(decide(rules(["bash(bun test:*)"]), "bash", bash(command))).toBe(
        "ask",
      );
    }
  });

  test("deny wins, even over read-only tools", () => {
    expect(
      decide(rules(["bash"], ["bash(rm:*)"]), "bash", bash("rm -rf x; ls")),
    ).toBe("deny");
    expect(
      decide(rules([], ["readFile(.env)"]), "readFile", { path: ".env" }),
    ).toBe("deny");
  });

  test("'always' saves the exact command, or the tool", () => {
    expect(alwaysRuleFor("bash", bash(" ls -la "))).toBe("bash(ls -la)");
    expect(alwaysRuleFor("writeFile", { path: "x" })).toBe("writeFile");
  });

  test("rules are saved to .nightcode/settings.json", () => {
    const settings = createFileProjectSettings(dir);
    settings.allow("bash(ls)");
    settings.allow("bash(ls)");
    expect(createFileProjectSettings(dir).rules().allow).toEqual(["bash(ls)"]);
    const saved = JSON.parse(
      readFileSync(join(dir, ".nightcode", "settings.json"), "utf-8"),
    );
    expect(saved.permissions.allow).toEqual(["bash(ls)"]);
  });
});

describe("edits", () => {
  test("a preview shows the diff without touching the file", async () => {
    writeFileSync("a.ts", "one\ntwo\n");
    const preview = await previewLocalTool("editFile", {
      path: "a.ts",
      oldString: "two",
      newString: "2",
    });
    expect(preview).toMatchObject({ kind: "diff", path: "a.ts", isNew: false });
    expect(preview?.kind === "diff" && preview.diff).toContain("-two\n+2");
    expect(readFileSync("a.ts", "utf-8")).toBe("one\ntwo\n");
  });

  test("an edit that cannot apply previews as an error", async () => {
    writeFileSync("a.ts", "x x\n");
    expect(
      await previewLocalTool("editFile", {
        path: "a.ts",
        oldString: "x",
        newString: "y",
      }),
    ).toEqual({
      kind: "error",
      message: "oldString is ambiguous; found 2 matches",
    });
  });

  test("$ patterns in the new text stay literal", async () => {
    writeFileSync("a.ts", "price\n");
    await executeLocalTool(
      "editFile",
      { path: "a.ts", oldString: "price", newString: "$&$1" },
      "BUILD",
    );
    expect(readFileSync("a.ts", "utf-8")).toBe("$&$1\n");
  });

  test("undo restores edited files and removes created ones", async () => {
    const checkpoints = new CheckpointStore();
    writeFileSync("a.ts", "before\n");
    checkpoints.beginTurn();
    const run = (tool: string, input: unknown) =>
      executeLocalTool(tool, input, "BUILD", { checkpoints });
    const result = (await run("writeFile", {
      path: "a.ts",
      content: "after\n",
    })) as {
      diff: string;
    };
    expect(result.diff).toContain("-before\n+after");
    await run("editFile", {
      path: "a.ts",
      oldString: "after",
      newString: "again",
    });
    await run("writeFile", { path: "new/b.ts", content: "new\n" });

    checkpoints.beginTurn(); // A later turn without changes is skipped.
    expect(await checkpoints.undo()).toHaveLength(2);
    expect(readFileSync("a.ts", "utf-8")).toBe("before\n");
    expect(existsSync(join("new", "b.ts"))).toBe(false);
    expect(await checkpoints.undo()).toEqual([]);
  });
});

describe("history", () => {
  test("skips blanks and repeats, and keeps the newest entries", () => {
    expect(appendHistory(["a"], "a")).toEqual(["a"]);
    expect(appendHistory(["a"], "  ")).toEqual(["a"]);
    const full = Array.from({ length: MAX_HISTORY }, (_, i) => `p${i}`);
    expect(appendHistory(full, "new").at(0)).toBe("p1");
  });

  test("survives a corrupt file", () => {
    const path = join(dir, "history.json");
    writeFileSync(path, "{nope");
    const store = createFileHistoryStore(path);
    expect(store.load()).toEqual([]);
    store.add("hello");
    expect(createFileHistoryStore(path).load()).toEqual(["hello"]);
  });
});

describe("usage and notes", () => {
  test("formats tokens and usage", () => {
    expect(formatTokens(950)).toBe("950");
    expect(formatTokens(45_210)).toBe("45.2K");
    expect(formatTokens(1_000_000)).toBe("1M");
    expect(
      formatUsage({ contextTokens: 0, contextShare: 0, credits: 0 }),
    ).toBeNull();
    expect(
      formatUsage({ contextTokens: 2000, contextShare: 0.002, credits: 1 }),
    ).toBe("2K · 1% context · 1 credit");
  });

  test("hidden notes are recognized", () => {
    expect(isHiddenNote(hiddenNote("x"))).toBe(true);
    expect(isHiddenNote("x")).toBe(false);
  });
});
