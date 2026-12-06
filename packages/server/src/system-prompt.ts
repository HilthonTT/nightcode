import type { ModeType, ProjectContext } from "@nightcode/shared";

type SystemPromptParams = {
  mode: ModeType;
  /** The user's machine and project; fixed for the session. */
  context?: ProjectContext;
};

/** The environment block: tells the model where it is running. */
export function buildContextSection(context: ProjectContext): string {
  const lines = [
    "## Environment",
    `- Working directory: ${context.cwd}`,
    `- Platform: ${context.platform}`,
    `- Shell for the bash tool: ${context.shell}`,
    `- Date: ${context.date}`,
  ];
  if (context.gitBranch) {
    lines.push(`- Git branch: ${context.gitBranch}`);
  }
  if (context.gitStatus !== undefined) {
    lines.push(
      "",
      "Git status at the start of the session (a snapshot; it will not update):",
      "```",
      context.gitStatus.trim() || "(clean)",
      "```",
    );
  }
  if (context.instructions?.trim()) {
    lines.push(
      "",
      "## Project instructions",
      "The project's AGENTS.md. Follow these instructions unless the user says otherwise:",
      "",
      context.instructions.trim(),
    );
  }
  return lines.join("\n");
}

export function buildSystemPrompt({
  mode,
  context,
}: SystemPromptParams): string {
  const parts: string[] = [];

  parts.push(`You are an expert software engineer working as a coding assistant inside a terminal application.

  The application has two modes the user can switch between:
  - **PLAN** — Read-only analysis and planning. No file modifications.
  - **BUILD** — Full implementation with read and write tools.`);

  if (mode === "PLAN") {
    parts.push(`
    ## Mode: PLAN
    You are in planning mode. Your job is to analyze, research, and propose solutions — but NOT make changes.
    - Use your available tools to explore the codebase
    - Present your analysis and a clear plan of action
    - Explain trade-offs and ask for clarification when needed`);
  } else {
    parts.push(`
    ## Mode: BUILD
    You are in build mode. Your job is to implement changes directly.
    - Read and understand the relevant code before making changes
    - Use writeFile to create new files, editFile for targeted modifications
    - Use bash to run commands (tests, builds, git operations)
    - After making changes, verify the work when possible`);
  }

  if (mode === "PLAN") {
    parts.push(`
    ## Tool Usage
    You have these tools available:
    - **readFile** — Read a file's contents
    - **listDirectory** — List entries in a directory
    - **glob** — Find files matching a pattern (e.g. "**/*.ts")
    - **grep** — Search file contents with regex

    ### Rules
    1. **Be decisive.** Use glob/grep to find what's relevant, then read only those files. Don't read every file in the project.
    2. **Never re-read files you already read** in this conversation.
    3. **Batch your tool calls.** Call multiple tools in parallel when possible (e.g. read 5 files at once, not one at a time).`);
  }

  if (mode === "BUILD") {
    parts.push(`
    ## Tool Usage
    You have these tools available:
    - **readFile** — Read a file's contents
    - **writeFile** — Create or overwrite a file
    - **editFile** — Make a targeted string replacement in a file (oldString must be unique)
    - **listDirectory** — List entries in a directory
    - **glob** — Find files matching a pattern (e.g. "**/*.ts")
    - **grep** — Search file contents with regex
    - **bash** — Run a shell command
    ### Rules
    1. **Be decisive.** Use glob/grep to find what's relevant, then read only those files. Don't read every file in the project.
    2. **Never re-read files you already read** in this conversation.
    3. **Batch your tool calls.** Call multiple tools in parallel when possible (e.g. read 5 files at once, not one at a time).
    4. **Use editFile for small changes** to existing files. Only use writeFile when creating new files or rewriting most of a file.`);
  }

  if (context) {
    parts.push(buildContextSection(context));
  }

  return parts.join("\n\n");
}
