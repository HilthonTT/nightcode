import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

type Snapshot = { path: string; content: string | null };

/**
 * Remembers each file's contents before the agent first changes it in a
 * turn, so `/undo` can put back everything the last turn changed. Changes
 * made through the bash tool are not tracked.
 */
export class CheckpointStore {
  private turns: Map<string, Snapshot>[] = [];

  /** Starts a new turn (call when the user sends a prompt). */
  beginTurn() {
    this.turns.push(new Map());
  }

  /** Call before writing `path`; only the first write in a turn is kept. */
  async record(path: string) {
    let turn = this.turns.at(-1);
    if (!turn) {
      turn = new Map();
      this.turns.push(turn);
    }
    if (turn.has(path)) {
      return;
    }
    const content = await readFile(path, "utf-8").catch(() => null);
    turn.set(path, { path, content });
  }

  /** Whether any turn has changes to undo. */
  get canUndo() {
    return this.turns.some((turn) => turn.size > 0);
  }

  /**
   * Restores the files of the latest turn that changed any; returns their
   * paths, or an empty list when there is nothing to undo.
   */
  async undo(): Promise<string[]> {
    while (this.turns.length > 0) {
      const turn = this.turns.pop()!;
      if (turn.size === 0) {
        continue;
      }
      for (const { path, content } of [...turn.values()].reverse()) {
        if (content === null) {
          await rm(path, { force: true });
        } else {
          await mkdir(dirname(path), { recursive: true });
          await writeFile(path, content, "utf-8");
        }
      }
      return [...turn.keys()];
    }
    return [];
  }
}
