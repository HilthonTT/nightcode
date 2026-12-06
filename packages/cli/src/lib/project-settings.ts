import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import type { PermissionRules } from "./permissions";

/** `.nightcode/settings.json` in the project: shared with the team via git. */
const settingsSchema = z.object({
  permissions: z
    .object({
      allow: z.array(z.string()).default([]),
      deny: z.array(z.string()).default([]),
    })
    .default({ allow: [], deny: [] }),
});

export type ProjectSettingsStore = {
  /** Current permission rules (re-read each time, so edits apply at once). */
  rules: () => PermissionRules;
  /** Adds an allow rule and saves it. */
  allow: (rule: string) => void;
};

export const settingsPath = (root: string) =>
  join(root, ".nightcode", "settings.json");

function readRaw(path: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf-8"));
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function parseRules(raw: unknown): PermissionRules {
  const result = settingsSchema.safeParse(raw);
  return result.success ? result.data.permissions : { allow: [], deny: [] };
}

export function createFileProjectSettings(root: string): ProjectSettingsStore {
  const path = settingsPath(root);
  return {
    rules: () => parseRules(readRaw(path)),
    allow: (rule) => {
      const raw = readRaw(path);
      const rules = parseRules(raw);
      if (rules.allow.includes(rule)) {
        return;
      }
      try {
        mkdirSync(dirname(path), { recursive: true });
        // Keep keys this version does not know about.
        const next = {
          ...raw,
          permissions: { ...rules, allow: [...rules.allow, rule] },
        };
        writeFileSync(path, `${JSON.stringify(next, null, 2)}\n`, "utf-8");
      } catch {
        // Saving is best effort; the rule still applies this session.
      }
    },
  };
}

export function createMemoryProjectSettings(
  initial: Partial<PermissionRules> = {},
): ProjectSettingsStore {
  let rules: PermissionRules = {
    allow: [...(initial.allow ?? [])],
    deny: [...(initial.deny ?? [])],
  };
  return {
    rules: () => rules,
    allow: (rule) => {
      if (!rules.allow.includes(rule)) {
        rules = { ...rules, allow: [...rules.allow, rule] };
      }
    },
  };
}
