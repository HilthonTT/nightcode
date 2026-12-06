import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Mode, type ModeType, toolInputSchemas } from "@nightcode/shared";
import { createTwoFilesPatch } from "diff";
import type { CheckpointStore } from "./checkpoints";

const MAX_FILE_SIZE = 10_000;
const MAX_RESULTS = 200;
const MAX_MATCHES = 50;
const MAX_OUTPUT = 20_000;
const DEFAULT_TIMEOUT = 30_000;
const MAX_LINE_LENGTH = 500;
/** grep skips files larger than this, and files that look binary. */
const MAX_GREP_FILE_SIZE = 1_000_000;
/** After a command exits, how long to wait for output its children still hold. */
const OUTPUT_GRACE_MS = 500;

/** Diffs longer than this are cut short in tool results. */
const MAX_DIFF = 8000;

export type LocalToolOptions = {
  /** Aborted when the user stops the agent; kills a running command. */
  signal?: AbortSignal;
  /** Remembers files before they change, for /undo. */
  checkpoints?: CheckpointStore;
};

/** What a tool call will do, shown when asking the user to approve it. */
export type ToolPreview =
  | { kind: "command"; command: string; description?: string }
  | { kind: "diff"; path: string; diff: string; isNew: boolean }
  | { kind: "error"; message: string };

/** A unified diff of one file, in the format `<diff>` renders. */
export function fileDiff(path: string, before: string, after: string) {
  return createTwoFilesPatch(path, path, before, after, undefined, undefined, {
    context: 3,
  });
}

/** The file contents an edit would produce; throws if the edit can't apply. */
async function plannedEdit(toolName: "writeFile" | "editFile", input: unknown) {
  if (toolName === "writeFile") {
    const { path, content } = toolInputSchemas.writeFile.parse(input);
    const { cwd, resolved } = resolveInsideCwd(path);
    const before = await readFile(resolved, "utf-8").catch(() => null);
    return { cwd, resolved, before, after: content };
  }
  const { path, oldString, newString } = toolInputSchemas.editFile.parse(input);
  const { cwd, resolved } = resolveInsideCwd(path);
  const before = await readFile(resolved, "utf-8");
  const occurrences = before.split(oldString).length - 1;
  if (occurrences === 0) {
    throw new Error("oldString not found in file");
  }
  if (occurrences > 1) {
    throw new Error(`oldString is ambiguous; found ${occurrences} matches`);
  }
  // A function replacement, so "$&" and friends in newString stay literal.
  return {
    cwd,
    resolved,
    before,
    after: before.replace(oldString, () => newString),
  };
}

/** Describes a write-like tool call before it runs. */
export async function previewLocalTool(
  toolName: string,
  input: unknown,
): Promise<ToolPreview | undefined> {
  try {
    if (toolName === "bash") {
      const { command, description } = toolInputSchemas.bash.parse(input);
      return { kind: "command", command, description };
    }
    if (toolName === "writeFile" || toolName === "editFile") {
      const { cwd, resolved, before, after } = await plannedEdit(
        toolName,
        input,
      );
      const path = toPosix(relative(cwd, resolved));
      return {
        kind: "diff",
        path,
        diff: fileDiff(path, before ?? "", after),
        isNew: before === null,
      };
    }
  } catch (error) {
    return {
      kind: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  return undefined;
}

/** Paths shown to the model always use forward slashes. */
const toPosix = (path: string) => path.split(sep).join("/");

const isIgnoredPath = (path: string) =>
  path
    .split(/[\\/]/)
    .some((part) => part === "node_modules" || part === ".git");

type Shell = {
  name: "bash" | "sh" | "powershell";
  args: (command: string) => string[];
};

let cachedShell: Shell | undefined;

/**
 * The shell for the bash tool: bash where there is one (Git Bash on Windows),
 * otherwise sh, or PowerShell on Windows without Git Bash.
 */
export function findShell(): Shell {
  if (cachedShell) {
    return cachedShell;
  }
  const bash = (path: string): Shell => ({
    name: "bash",
    args: (command) => [path, "-c", command],
  });
  if (process.platform === "win32") {
    const gitBash = [
      join(
        process.env.ProgramFiles ?? "C:\\Program Files",
        "Git",
        "bin",
        "bash.exe",
      ),
      join(
        process.env.LOCALAPPDATA ?? "",
        "Programs",
        "Git",
        "bin",
        "bash.exe",
      ),
    ].find((path) => existsSync(path));
    const onPath = Bun.which("bash");
    // System32\bash.exe starts WSL, where Windows paths do not work.
    const usable =
      gitBash ??
      (onPath && !onPath.toLowerCase().includes("system32")
        ? onPath
        : undefined);
    cachedShell = usable
      ? bash(usable)
      : {
          name: "powershell",
          args: (command) => [
            "powershell.exe",
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            command,
          ],
        };
  } else {
    const onPath = Bun.which("bash");
    cachedShell = onPath
      ? bash(onPath)
      : { name: "sh", args: (command) => ["/bin/sh", "-c", command] };
  }
  return cachedShell;
}

/** Reads a stream in the background; `text()` returns what arrived so far. */
function collect(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let text = "";
  const done = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        text += decoder.decode(value, { stream: true });
      }
    } catch {
      // Cancelled below, or the process went away.
    }
  })();
  return {
    done,
    text: () => text,
    cancel: () => reader.cancel().catch(() => {}),
  };
}

/** A pure-JS grep: works the same on every OS, no grep binary needed. */
async function grepFiles(
  pattern: string,
  root: string,
  cwd: string,
  include: string | undefined,
) {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern);
  } catch (error) {
    throw new Error(
      `Invalid regex: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  // Like grep --include, a pattern without a slash matches the file name.
  const fileGlob = new Bun.Glob(
    !include ? "**/*" : include.includes("/") ? include : `**/${include}`,
  );
  const files: string[] = [];
  for await (const file of fileGlob.scan({
    cwd: root,
    dot: true,
    onlyFiles: true,
  })) {
    if (!isIgnoredPath(file)) {
      files.push(file);
    }
  }
  files.sort();

  const matches: { file: string; line: number; content: string }[] = [];
  for (const file of files) {
    const path = resolve(root, file);
    const info = await stat(path).catch(() => null);
    if (!info || info.size > MAX_GREP_FILE_SIZE) {
      continue;
    }
    const content = await readFile(path, "utf-8").catch(() => null);
    if (content === null || content.slice(0, 8000).includes("\0")) {
      continue;
    }
    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (!regex.test(line)) {
        continue;
      }
      if (matches.length >= MAX_MATCHES) {
        return { matches, truncated: true as const };
      }
      matches.push({
        file: toPosix(relative(cwd, path)),
        line: i + 1,
        content:
          line.length > MAX_LINE_LENGTH
            ? `${line.slice(0, MAX_LINE_LENGTH)}...`
            : line,
      });
    }
  }
  return { matches };
}

function resolveInsideCwd(path: string) {
  const cwd = process.cwd();
  const resolved = resolve(cwd, path);
  const rel = relative(cwd, resolved);

  if (rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error("Path is outside the project directory");
  }

  return { cwd, resolved };
}

function truncate(value: string, limit: number) {
  return value.length > limit
    ? `${value.slice(0, limit)}\n... (truncated, ${value.length} total chars)`
    : value;
}

export async function executeLocalTool(
  toolName: string,
  input: unknown,
  mode: ModeType,
  { signal, checkpoints }: LocalToolOptions = {},
) {
  if (
    mode === Mode.PLAN &&
    !["readFile", "listDirectory", "glob", "grep"].includes(toolName)
  ) {
    throw new Error(`Tool ${toolName} is not available in PLAN mode`);
  }

  switch (toolName) {
    case "readFile": {
      const { path } = toolInputSchemas.readFile.parse(input);
      const { resolved } = resolveInsideCwd(path);
      const content = await readFile(resolved, "utf-8");
      return content.length > MAX_FILE_SIZE
        ? {
            content: content.slice(0, MAX_FILE_SIZE),
            truncated: true,
            totalLength: content.length,
          }
        : { content };
    }
    case "listDirectory": {
      const { path } = toolInputSchemas.listDirectory.parse(input);
      const { cwd, resolved } = resolveInsideCwd(path);
      const entries = await readdir(resolved);
      const results: { name: string; type: "file" | "directory" }[] = [];

      for (const entry of entries) {
        if (entry.startsWith(".") || entry === "node_modules") {
          continue;
        }
        const info = await stat(join(resolved, entry));
        results.push({
          name: entry,
          type: info.isDirectory() ? "directory" : "file",
        });
      }

      results.sort((a, b) =>
        a.type !== b.type
          ? a.type === "directory"
            ? -1
            : 1
          : a.name.localeCompare(b.name),
      );
      return {
        path: toPosix(relative(cwd, resolved)) || ".",
        entries: results,
      };
    }
    case "glob": {
      const { pattern, path } = toolInputSchemas.glob.parse(input);
      const { cwd, resolved } = resolveInsideCwd(path);
      const glob = new Bun.Glob(pattern);
      const files: string[] = [];
      let truncated = false;

      for await (const match of glob.scan({
        cwd: resolved,
        dot: false,
        onlyFiles: true,
      })) {
        if (isIgnoredPath(match)) {
          continue;
        }
        if (files.length >= MAX_RESULTS) {
          truncated = true;
          break;
        }
        files.push(toPosix(relative(cwd, resolve(resolved, match))));
      }

      files.sort();
      return { files, ...(truncated ? { truncated: true } : {}) };
    }
    case "grep": {
      const { pattern, path, include } = toolInputSchemas.grep.parse(input);
      const { cwd, resolved } = resolveInsideCwd(path);
      const result = await grepFiles(pattern, resolved, cwd, include);
      return result.matches.length === 0
        ? { matches: [], message: "No matches found" }
        : result;
    }
    case "writeFile":
    case "editFile": {
      const { cwd, resolved, before, after } = await plannedEdit(
        toolName,
        input,
      );
      await checkpoints?.record(resolved);
      await mkdir(dirname(resolved), { recursive: true });
      await writeFile(resolved, after, "utf-8");
      const path = toPosix(relative(cwd, resolved));
      return {
        success: true as const,
        path,
        ...(toolName === "writeFile"
          ? { bytesWritten: Buffer.byteLength(after, "utf-8") }
          : {}),
        ...(before === null ? { created: true } : {}),
        diff: truncate(fileDiff(path, before ?? "", after), MAX_DIFF),
      };
    }
    case "bash": {
      const { command, timeout = DEFAULT_TIMEOUT } =
        toolInputSchemas.bash.parse(input);
      const shell = findShell();
      const proc = Bun.spawn(shell.args(command), {
        cwd: resolveInsideCwd(".").resolved,
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
        env: { ...process.env, TERM: "dumb" },
      });
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        proc.kill();
      }, timeout);
      const onAbort = () => proc.kill();
      signal?.addEventListener("abort", onAbort, { once: true });

      const stdout = collect(proc.stdout);
      const stderr = collect(proc.stderr);
      try {
        const exitCode = await proc.exited;
        // A background child can keep the pipes open after the shell exits.
        await Promise.race([
          Promise.all([stdout.done, stderr.done]),
          Bun.sleep(OUTPUT_GRACE_MS),
        ]);
        stdout.cancel();
        stderr.cancel();
        return {
          stdout: truncate(stdout.text(), MAX_OUTPUT),
          stderr: truncate(stderr.text(), MAX_OUTPUT),
          exitCode,
          shell: shell.name,
          ...(timedOut ? { timedOut: true, timeoutMs: timeout } : {}),
        };
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
      }
    }
    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}
