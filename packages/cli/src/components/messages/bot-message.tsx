import { TextAttributes } from "@opentui/core";
import prettyMs from "pretty-ms";
import type { AgentMode } from "../../config/agents";
import type { Message } from "../../hooks/use-chat";
import { useTheme } from "../../providers";
import { FileDiff } from "../file-diff";
import { Markdown } from "../markdown";
import { ThinBorderChars } from "../ui/borders";

type MessagePart = Message["parts"][number];
type ToolPart = Extract<
  MessagePart,
  { type: `tool-${string}` | "dynamic-tool" }
>;

type BotMessageProps = {
  parts: readonly MessagePart[];
  agent: AgentMode;
  /** Short model label for the footer. */
  model: string;
  durationMs?: number;
};

function isToolPart(part: MessagePart): part is ToolPart {
  return part.type === "dynamic-tool" || part.type.startsWith("tool-");
}

/** `readFile` → `Read file` */
export function formatToolName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

function formatToolArgs(part: ToolPart): string {
  if (!("input" in part) || part.input == null) {
    return "";
  }
  // File contents belong in the diff, not on the title line.
  const name = toolName(part);
  if (
    (name === "writeFile" || name === "editFile") &&
    typeof part.input === "object" &&
    "path" in part.input
  ) {
    return String(part.input.path);
  }
  if (typeof part.input !== "object") {
    return String(part.input);
  }
  return Object.values(part.input).map(String).join(" ");
}

/** The diff a finished file edit returned, if any. */
export function editDiff(
  part: ToolPart,
): { path: string; diff: string } | null {
  if (part.state !== "output-available") {
    return null;
  }
  const output = part.output as { path?: unknown; diff?: unknown } | null;
  return typeof output?.diff === "string" && typeof output.path === "string"
    ? { path: output.path, diff: output.diff }
    : null;
}

function toolName(part: ToolPart): string {
  return part.type === "dynamic-tool"
    ? part.toolName
    : part.type.slice("tool-".length);
}

/** A reply from the agent: reasoning, tool activity and text, then a footer. */
export function BotMessage({
  parts,
  agent,
  model,
  durationMs,
}: BotMessageProps) {
  const { colors } = useTheme();

  return (
    <box flexDirection="column" width="100%" gap={1}>
      {parts.map((part, i) => {
        if (part.type === "reasoning") {
          if (!part.text.trim()) {
            return null;
          }
          return (
            <box
              // biome-ignore lint/suspicious/noArrayIndexKey: parts only append
              key={`reasoning-${i}`}
              border={["left"]}
              borderColor={colors.thinkingBorder}
              customBorderChars={ThinBorderChars}
              paddingX={2}
            >
              <text fg={colors.textMuted} wrapMode="word">
                <span fg={colors.thinking}>Thinking</span> {part.text}
              </text>
            </box>
          );
        }

        if (isToolPart(part)) {
          const pending =
            part.state !== "output-available" && part.state !== "output-error";
          const diff = editDiff(part);
          return (
            <box
              key={part.toolCallId}
              flexDirection="column"
              border={["left"]}
              borderColor={colors.thinkingBorder}
              customBorderChars={ThinBorderChars}
              paddingX={2}
            >
              <text fg={colors.textMuted} wrapMode="word">
                <span fg={colors.info}>{formatToolName(toolName(part))}</span>{" "}
                {formatToolArgs(part)}
                {pending ? " …" : ""}
                {part.state === "output-error" ? (
                  <span fg={colors.error}> {part.errorText}</span>
                ) : null}
              </text>
              {diff && <FileDiff diff={diff.diff} path={diff.path} />}
            </box>
          );
        }

        if (part.type === "text") {
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: parts only append
            <box key={`text-${i}`} paddingX={3}>
              <Markdown
                content={part.text}
                streaming={part.state === "streaming"}
              />
            </box>
          );
        }

        return null;
      })}

      <box flexDirection="row" gap={1} paddingX={3}>
        <text fg={colors[agent.colorKey]}>◉</text>
        <text fg={colors.text}>{agent.label}</text>
        <text fg={colors.dimSeparator}>›</text>
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          {model}
        </text>
        {durationMs != null && (
          <>
            <text fg={colors.dimSeparator}>›</text>
            <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
              {prettyMs(durationMs)}
            </text>
          </>
        )}
      </box>
    </box>
  );
}
