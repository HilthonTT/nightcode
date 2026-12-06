/**
 * Which agent tool calls may run without asking.
 *
 * Rules look like Claude Code's: `editFile` covers every call of a tool,
 * `bash(git status)` one exact command, and `bash(bun test:*)` every command
 * that starts with `bun test`. Deny rules win over allow rules.
 */

export type PermissionRules = {
  allow: readonly string[];
  deny: readonly string[];
};

export type PermissionDecision = "allow" | "deny" | "ask";

/** Tools that only read, and never need approval. */
export const READ_ONLY_TOOLS: ReadonlySet<string> = new Set([
  "readFile",
  "listDirectory",
  "glob",
  "grep",
]);

type ParsedRule = { tool: string; pattern?: string; prefix: boolean };

export function parseRule(rule: string): ParsedRule | null {
  const match = /^([A-Za-z][\w-]*)(?:\((.*)\))?$/s.exec(rule.trim());
  if (!match) {
    return null;
  }
  const [, tool, inner] = match;
  if (inner === undefined) {
    return { tool: tool!, prefix: false };
  }
  return inner.endsWith(":*")
    ? { tool: tool!, pattern: inner.slice(0, -2), prefix: true }
    : { tool: tool!, pattern: inner, prefix: false };
}

/** Shell syntax that can chain or redirect, so a prefix rule can't vouch for it. */
const SHELL_CONTROL = /[;&|`<>\n]|\$\(/;

/** The text a rule's pattern is matched against, e.g. the bash command. */
function subjectOf(tool: string, input: unknown): string | undefined {
  if (typeof input !== "object" || input === null) {
    return undefined;
  }
  const record = input as Record<string, unknown>;
  const value = tool === "bash" ? record.command : record.path;
  return typeof value === "string" ? value.trim() : undefined;
}

function ruleMatches(
  rule: ParsedRule,
  tool: string,
  input: unknown,
  mode: "allow" | "deny",
): boolean {
  if (rule.tool !== tool) {
    return false;
  }
  if (rule.pattern === undefined) {
    return true;
  }
  const subject = subjectOf(tool, input);
  if (subject === undefined) {
    return false;
  }
  if (!rule.prefix) {
    return subject === rule.pattern;
  }
  if (!subject.startsWith(rule.pattern)) {
    return false;
  }
  // "git status:*" must not approve "git status && rm -rf ~". A deny rule
  // still matches, so `bash(rm:*)` blocks "rm -rf x; ls".
  return mode === "deny" || !SHELL_CONTROL.test(subject);
}

export function decide(
  rules: PermissionRules,
  tool: string,
  input: unknown,
): PermissionDecision {
  const matchesAny = (list: readonly string[], mode: "allow" | "deny") =>
    list.some((text) => {
      const rule = parseRule(text);
      return rule !== null && ruleMatches(rule, tool, input, mode);
    });

  if (matchesAny(rules.deny, "deny")) {
    return "deny";
  }
  if (READ_ONLY_TOOLS.has(tool) || matchesAny(rules.allow, "allow")) {
    return "allow";
  }
  return "ask";
}

/** The rule "always allow" saves for this call. */
export function alwaysRuleFor(tool: string, input: unknown): string {
  const subject = tool === "bash" ? subjectOf(tool, input) : undefined;
  return subject ? `bash(${subject})` : tool;
}
