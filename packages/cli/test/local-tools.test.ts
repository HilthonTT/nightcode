import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { executeLocalTool, findShell } from "../src/lib/local-tools";

let root: string;
let previousCwd: string;

// The tools work in process.cwd(), like the CLI does.
beforeEach(() => {
  previousCwd = process.cwd();
  root = mkdtempSync(join(tmpdir(), "nightcode-tools-"));
  mkdirSync(join(root, "src", "lib"), { recursive: true });
  mkdirSync(join(root, "node_modules", "pkg"), { recursive: true });
  writeFileSync(
    join(root, "src", "app.ts"),
    "const a = 1;\nexport const TODO = 2;\n",
  );
  writeFileSync(join(root, "src", "lib", "util.ts"), "// TODO: tidy\r\n");
  writeFileSync(join(root, "src", "notes.md"), "TODO in markdown\n");
  writeFileSync(join(root, "node_modules", "pkg", "index.ts"), "TODO\n");
  writeFileSync(join(root, "logo.bin"), "TODO\0binary");
  process.chdir(root);
});

afterEach(() => {
  process.chdir(previousCwd);
  rmSync(root, { recursive: true, force: true });
});

const run = (tool: string, input: unknown, signal?: AbortSignal) =>
  executeLocalTool(tool, input, "BUILD", { signal });

describe("grep", () => {
  test("finds matches without a grep binary, skipping node_modules and binaries", async () => {
    expect(await run("grep", { pattern: "TODO", path: "." })).toEqual({
      matches: [
        { file: "src/app.ts", line: 2, content: "export const TODO = 2;" },
        { file: "src/lib/util.ts", line: 1, content: "// TODO: tidy" },
        { file: "src/notes.md", line: 1, content: "TODO in markdown" },
      ],
    });
  });

  test("include filters by file name at any depth", async () => {
    const result = (await run("grep", {
      pattern: "TO+DO",
      path: ".",
      include: "*.ts",
    })) as { matches: { file: string }[] };
    expect(result.matches.map((m) => m.file)).toEqual([
      "src/app.ts",
      "src/lib/util.ts",
    ]);
  });

  test("reports no matches and rejects a bad regex", async () => {
    expect(await run("grep", { pattern: "nothing-here", path: "." })).toEqual({
      matches: [],
      message: "No matches found",
    });
    await expect(run("grep", { pattern: "(", path: "." })).rejects.toThrow(
      "Invalid regex",
    );
  });
});

describe("paths", () => {
  test("tools refuse paths outside the project", async () => {
    await expect(run("readFile", { path: "../outside.txt" })).rejects.toThrow(
      "outside the project",
    );
  });

  test("results use forward slashes on every OS", async () => {
    const result = (await run("glob", { pattern: "**/*.ts", path: "." })) as {
      files: string[];
    };
    expect(result.files).toEqual(["src/app.ts", "src/lib/util.ts"]);
  });
});

describe("bash", () => {
  test("runs in the project with a shell this OS has", async () => {
    const result = (await run("bash", { command: "echo hello" })) as {
      stdout: string;
      exitCode: number;
      shell: string;
    };
    expect(result.stdout.trim()).toBe("hello");
    expect(result.exitCode).toBe(0);
    expect(result.shell).toBe(findShell().name);
  });

  test("a command that runs too long is stopped and says so", async () => {
    const result = (await run("bash", {
      command: "sleep 5",
      timeout: 200,
    })) as { timedOut?: boolean };
    expect(result.timedOut).toBe(true);
  });

  test("stopping the agent kills the command", async () => {
    const controller = new AbortController();
    const started = Date.now();
    const pending = run("bash", { command: "sleep 5" }, controller.signal);
    setTimeout(() => controller.abort(), 100);
    await pending;
    expect(Date.now() - started).toBeLessThan(3000);
  });
});
