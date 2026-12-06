import { SUMMARY_PREFIX } from "@nightcode/shared";
import { useTheme } from "../../providers";
import { ThinBorderChars } from "../ui/borders";

/** Where /compact replaced the conversation with a summary. */
export function SummaryMessage({ text }: { text: string }) {
  const { colors } = useTheme();
  const summary = text.startsWith(SUMMARY_PREFIX)
    ? text.slice(SUMMARY_PREFIX.length).trim()
    : text;

  return (
    <box flexDirection="column" width="100%" gap={1}>
      <text fg={colors.info}>── Conversation compacted ──</text>
      <box
        border={["left"]}
        borderColor={colors.thinkingBorder}
        customBorderChars={ThinBorderChars}
        paddingX={2}
      >
        <text fg={colors.textMuted} wrapMode="word">
          {summary}
        </text>
      </box>
    </box>
  );
}
