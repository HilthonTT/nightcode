import type { SupportedProvider } from "@nightcode/shared";
import type { ModelMessage, SystemModelMessage } from "ai";

const EPHEMERAL = {
  anthropic: { cacheControl: { type: "ephemeral" as const } },
};

/**
 * Marks prompt-cache breakpoints for Anthropic: one on the system prompt
 * (which also covers the tools, rendered before it) and one on the newest
 * message, so each agent step re-reads the whole conversation from cache.
 * OpenAI caches automatically and needs nothing.
 */
export function withPromptCache(
  provider: SupportedProvider,
  system: string,
  messages: ModelMessage[],
): { system: string | SystemModelMessage; messages: ModelMessage[] } {
  if (provider !== "anthropic") {
    return { system, messages };
  }
  const last = messages.at(-1);
  return {
    system: { role: "system", content: system, providerOptions: EPHEMERAL },
    messages: last
      ? [
          ...messages.slice(0, -1),
          {
            ...last,
            providerOptions: { ...last.providerOptions, ...EPHEMERAL },
          } as ModelMessage,
        ]
      : messages,
  };
}
