import { homedir } from "node:os";
import { sep } from "node:path";

/** `path` with the home directory shortened to `~`, using forward slashes. */
export function displayPath(path: string, home: string = homedir()): string {
  const normalized = path.split(sep).join("/");
  const normalizedHome = home.split(sep).join("/");
  if (
    normalizedHome &&
    (normalized === normalizedHome ||
      normalized.startsWith(`${normalizedHome}/`))
  ) {
    return `~${normalized.slice(normalizedHome.length)}`;
  }
  return normalized;
}
