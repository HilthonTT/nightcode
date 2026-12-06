import { readdir } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";

/** An `@path` token under the cursor: its range in the text and the query. */
export type MentionMatch = {
  start: number;
  end: number;
  query: string;
};

export type MentionCandidate = {
  /** Path relative to the root; directories end with `/`. */
  path: string;
  kind: "file" | "directory";
};

const MENTION_QUERY_CHARACTER = /[A-Za-z0-9._/-]/;
/** Cap on results when falling back to a recursive search. */
const MAX_FALLBACK_CANDIDATES = 32;
const IGNORED_DIRECTORIES = new Set(["node_modules", ".git"]);

const isQueryCharacter = (character: string) =>
  MENTION_QUERY_CHARACTER.test(character);

/**
 * Finds the `@mention` the cursor is in, if any. An `@` preceded by a path
 * character (as in an email address) does not start a mention.
 */
export function findActiveMention(
  text: string,
  cursorOffset: number,
): MentionMatch | null {
  const cursor = Math.max(0, Math.min(cursorOffset, text.length));

  let start = cursor;
  while (start > 0 && !/\s/.test(text[start - 1]!)) {
    start -= 1;
  }
  let end = cursor;
  while (end < text.length && !/\s/.test(text[end]!)) {
    end += 1;
  }

  const token = text.slice(start, end);
  const relativeCursor = cursor - start;
  const at = token.lastIndexOf("@", relativeCursor);
  if (at === -1) {
    return null;
  }
  const before = token[at - 1];
  if (before && isQueryCharacter(before)) {
    return null;
  }

  let mentionEnd = at + 1;
  while (mentionEnd < token.length && isQueryCharacter(token[mentionEnd]!)) {
    mentionEnd += 1;
  }
  if (relativeCursor < at || relativeCursor > mentionEnd) {
    return null;
  }

  return {
    start: start + at,
    end: start + mentionEnd,
    query: token.slice(at + 1, mentionEnd),
  };
}

/**
 * Text after picking `candidate` for `mention`, and where the cursor goes.
 * Files get a trailing space; directories don't, so the user can keep going.
 */
export function applyMention(
  text: string,
  mention: MentionMatch,
  candidate: MentionCandidate,
): { text: string; cursor: number } {
  const insertion =
    candidate.kind === "directory" ? candidate.path : `${candidate.path} `;
  return {
    text: `${text.slice(0, mention.start)}@${insertion}${text.slice(mention.end)}`,
    cursor: mention.start + 1 + insertion.length,
  };
}

function isInside(root: string, target: string) {
  const rel = relative(root, target);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function toCandidate(
  directoryPart: string,
  name: string,
  isDirectory: boolean,
): MentionCandidate {
  const path = directoryPart ? `${directoryPart}/${name}` : name;
  return isDirectory
    ? { path: `${path}/`, kind: "directory" }
    : { path, kind: "file" };
}

/**
 * Files and folders matching `query` under `root`. `src/co` lists entries of
 * `src` starting with `co`, folders first. A bare name with no direct match
 * falls back to a recursive search. Paths outside `root` give nothing.
 */
export async function getMentionCandidates(
  query: string,
  root: string,
): Promise<MentionCandidate[]> {
  const normalized = query.startsWith("./") ? query.slice(2) : query;
  if (normalized.startsWith("/")) {
    return [];
  }

  const slash = normalized.lastIndexOf("/");
  const directoryPart = slash === -1 ? "" : normalized.slice(0, slash);
  const namePrefix = normalized.slice(slash + 1).toLowerCase();
  const showHidden = namePrefix.startsWith(".");
  const visible = (name: string) => showHidden || !name.startsWith(".");

  const directory = resolve(root, directoryPart || ".");
  if (!isInside(root, directory)) {
    return [];
  }

  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const direct = entries
      .filter((entry) => visible(entry.name))
      .filter((entry) => entry.name.toLowerCase().startsWith(namePrefix))
      .sort((a, b) =>
        a.isDirectory() !== b.isDirectory()
          ? a.isDirectory()
            ? -1
            : 1
          : a.name.localeCompare(b.name),
      )
      .map((entry) =>
        toCandidate(directoryPart, entry.name, entry.isDirectory()),
      );

    if (direct.length > 0 || directoryPart !== "" || namePrefix === "") {
      return direct;
    }

    const found: MentionCandidate[] = [];
    const visit = async (absolute: string, part: string): Promise<void> => {
      const children = await readdir(absolute, { withFileTypes: true });
      for (const entry of children) {
        if (found.length >= MAX_FALLBACK_CANDIDATES) {
          return;
        }
        if (!visible(entry.name)) {
          continue;
        }
        const isDirectory = entry.isDirectory();
        if (isDirectory && IGNORED_DIRECTORIES.has(entry.name)) {
          continue;
        }
        if (entry.name.toLowerCase().startsWith(namePrefix)) {
          found.push(toCandidate(part, entry.name, isDirectory));
        }
        if (isDirectory) {
          await visit(
            resolve(absolute, entry.name),
            part ? `${part}/${entry.name}` : entry.name,
          );
        }
      }
    };
    await visit(root, "");
    return found.sort((a, b) => a.path.localeCompare(b.path));
  } catch {
    return [];
  }
}
