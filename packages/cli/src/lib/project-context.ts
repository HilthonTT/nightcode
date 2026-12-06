import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ProjectContext } from "@nightcode/shared";
import { findShell } from "./local-tools";

const MAX_GIT_STATUS = 4000;
const MAX_INSTRUCTIONS = 40_000;
/** Files read as project instructions, first found wins. */
export const INSTRUCTION_FILES = ["AGENTS.md", "CLAUDE.md"] as const;

async function git(root: string, args: string[]): Promise<string | undefined> {
  try {
    const proc = Bun.spawn(["git", ...args], {
      cwd: root,
      stdout: "pipe",
      stderr: "ignore",
      stdin: "ignore",
    });
    const [text, code] = await Promise.all([
      new Response(proc.stdout).text(),
      proc.exited,
    ]);
    return code === 0 ? text : undefined;
  } catch {
    return undefined;
  }
}

const clip = (text: string, limit: number) =>
  text.length > limit ? `${text.slice(0, limit)}\n... (truncated)` : text;

/** Reads the project's AGENTS.md (or CLAUDE.md), if it has one. */
export async function readProjectInstructions(root: string) {
  for (const name of INSTRUCTION_FILES) {
    const text = await readFile(join(root, name), "utf-8").catch(() => null);
    if (text?.trim()) {
      return clip(text, MAX_INSTRUCTIONS - 20);
    }
  }
  return undefined;
}

/**
 * What the model should know about where it runs. Captured once per session
 * so the system prompt stays byte-identical and its prompt cache keeps hitting.
 */
export async function collectProjectContext(
  root: string,
  now: Date = new Date(),
): Promise<ProjectContext> {
  const [branch, status, instructions] = await Promise.all([
    git(root, ["rev-parse", "--abbrev-ref", "HEAD"]),
    git(root, ["status", "--short"]),
    readProjectInstructions(root),
  ]);
  return {
    platform: process.platform,
    shell: findShell().name,
    cwd: root.split("\\").join("/"),
    date: now.toISOString().slice(0, 10),
    ...(branch?.trim() ? { gitBranch: branch.trim() } : {}),
    ...(status !== undefined
      ? { gitStatus: clip(status, MAX_GIT_STATUS - 20) }
      : {}),
    ...(instructions ? { instructions } : {}),
  };
}
