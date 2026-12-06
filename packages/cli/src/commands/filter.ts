import type { Command } from "./types";

/**
 * If `text` is a slash-command prefix the user is still typing (`/`, `/the`),
 * return the part after the slash; otherwise null. Typing a space ends the
 * command name, which closes the menu.
 */
export function getCommandQuery(text: string): string | null {
  if (!text.startsWith("/")) {
    return null;
  }
  const query = text.slice(1);
  return /\s/.test(query) ? null : query;
}

/** Commands whose name starts with `query` (case-insensitive). */
export function filterCommands(
  commands: readonly Command[],
  query: string,
): readonly Command[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return commands;
  }
  return commands.filter((cmd) => cmd.name.toLowerCase().startsWith(needle));
}

/**
 * Resolve a fully typed command such as `/theme` or `/new  ` submitted
 * without picking it from the menu.
 */
export function findExactCommand(
  commands: readonly Command[],
  text: string,
): Command | undefined {
  const match = /^\/(\S+)/.exec(text.trim());
  if (!match) {
    return undefined;
  }
  const name = match[1]!.toLowerCase();
  return commands.find((cmd) => cmd.name.toLowerCase() === name);
}
