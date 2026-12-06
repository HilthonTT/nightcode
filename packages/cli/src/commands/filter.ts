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

/** Shorter queries match names only; descriptions would add noise. */
const MIN_DESCRIPTION_QUERY = 3;

export type CommandMatch = {
  command: Command;
  /** Range of the query inside `command.name`, for highlighting; null if it matched the description. */
  nameMatch: { start: number; end: number } | null;
};

/**
 * Commands matching `query` (case-insensitive), best first: name prefix,
 * then name substring, then description substring. Registry order is kept
 * within each group.
 */
export function matchCommands(
  commands: readonly Command[],
  query: string,
): CommandMatch[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return commands.map((command) => ({ command, nameMatch: null }));
  }

  const ranked: { match: CommandMatch; rank: number }[] = [];
  for (const command of commands) {
    const start = command.name.toLowerCase().indexOf(needle);
    if (start !== -1) {
      ranked.push({
        match: { command, nameMatch: { start, end: start + needle.length } },
        rank: start === 0 ? 0 : 1,
      });
    } else if (
      needle.length >= MIN_DESCRIPTION_QUERY &&
      command.description.toLowerCase().includes(needle)
    ) {
      ranked.push({ match: { command, nameMatch: null }, rank: 2 });
    }
  }
  // Array.prototype.sort is stable, so registry order survives within a rank.
  return ranked.sort((a, b) => a.rank - b.rank).map(({ match }) => match);
}

/** The commands from `matchCommands`, without match details. */
export function filterCommands(
  commands: readonly Command[],
  query: string,
): readonly Command[] {
  return matchCommands(commands, query).map(({ command }) => command);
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
