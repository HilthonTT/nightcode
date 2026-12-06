import type { Message } from "../hooks/use-chat";

/** Compact the conversation before a prompt once the context is this full. */
export const AUTO_COMPACT_AT = 0.8;

export type SessionUsage = {
  /** Prompt plus output of the latest model call. */
  contextTokens: number;
  /** contextTokens as a share of the model's context window (0–1). */
  contextShare: number;
  /** Credits used by the replies still in the conversation. */
  credits: number;
};

export function sessionUsage(
  messages: readonly Message[],
  contextWindow: number,
): SessionUsage {
  const latest = messages.findLast(
    (m) => m.role === "assistant" && m.metadata?.contextTokens,
  );
  const contextTokens = latest?.metadata?.contextTokens ?? 0;
  const credits = messages.reduce(
    (sum, m) => sum + (m.role === "assistant" ? (m.metadata?.credits ?? 0) : 0),
    0,
  );
  return {
    contextTokens,
    contextShare: contextWindow > 0 ? contextTokens / contextWindow : 0,
    credits,
  };
}

/** 45210 → "45.2K", 1200000 → "1.2M" */
export function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return String(tokens);
}

/** "12% context · 34 credits", or null before the first reply. */
export function formatUsage(usage: SessionUsage): string | null {
  if (usage.contextTokens === 0 && usage.credits === 0) {
    return null;
  }
  const percent = Math.max(1, Math.round(usage.contextShare * 100));
  const credits = `${usage.credits} ${usage.credits === 1 ? "credit" : "credits"}`;
  return usage.contextTokens > 0
    ? `${formatTokens(usage.contextTokens)} · ${percent}% context · ${credits}`
    : credits;
}
