import type { UIMessage } from "ai";

export const INTERRUPTED_TOOL_ERROR = "Interrupted before the tool finished";

type ToolPartState = { state?: string };

const isToolPart = (part: UIMessage["parts"][number]) =>
  part.type === "dynamic-tool" || part.type.startsWith("tool-");

/**
 * Makes a message safe to store and to replay to the model later: a tool call
 * still waiting for the CLI's result becomes an error result (the CLI replaces
 * it with the real output on its next request), and a half-streamed call is
 * dropped since its input may not parse.
 */
export function closeOpenToolCalls<M extends UIMessage>(message: M): M {
  if (message.role !== "assistant") {
    return message;
  }
  let changed = false;
  type Part = UIMessage["parts"][number];
  const parts = message.parts.flatMap((part): Part[] => {
    if (!isToolPart(part)) {
      return [part];
    }
    const { state } = part as ToolPartState;
    if (state === "output-available" || state === "output-error") {
      return [part];
    }
    changed = true;
    if (state === "input-streaming") {
      return [];
    }
    return [
      {
        ...part,
        state: "output-error",
        errorText: INTERRUPTED_TOOL_ERROR,
      } as Part,
    ];
  });
  return changed ? ({ ...message, parts } as M) : message;
}

/** Steps in a message: each request adds one, so this tells them apart. */
export function countSteps(message: UIMessage) {
  return Math.max(
    1,
    message.parts.filter((part) => part.type === "step-start").length,
  );
}
