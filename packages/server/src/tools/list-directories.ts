import { resolve, relative, join } from "path";
import { readdir, readFile, stat } from "fs/promises";
import { tool } from "ai";
import { z } from "zod";

export function createListDirectories(cwd: string) {
  return tool({
    description:
      "List files and directories in a project directory. Returns names with type indicators.",
    inputSchema: z.object({
      path: z
        .string()
        .describe("Relative path to the file to read")
        .default("."),
    }),
    execute: async ({ path }) => {
      const resolved = resolve(cwd, path);

      if (!resolved.startsWith(cwd)) {
        return { error: "Path is outside the project directory" };
      }

      try {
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

        results.sort((a, b) => {
          if (a.type !== b.type) {
            return a.type === "directory" ? -1 : 1;
          }
          return a.name.localeCompare(b.name);
        });

        return {
          path: relative(cwd, resolved) || ".",
          entries: results,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        return { error: `Failed to read file: ${message}` };
      }
    },
  });
}
