import { TextAttributes } from "@opentui/core";
import { useApp, usePromptConfig, useTheme } from "../providers";

/** Mode › model on the left, working directory on the right. */
export function StatusBar() {
  const { colors } = useTheme();
  const { agent, model } = usePromptConfig();
  const { cwd } = useApp();

  return (
    <box flexDirection="row" justifyContent="space-between" gap={2}>
      <box flexDirection="row" gap={1} flexShrink={0}>
        <text fg={colors[agent.colorKey]} attributes={TextAttributes.BOLD}>
          {agent.label}
        </text>
        <text attributes={TextAttributes.DIM} fg={colors.dimSeparator}>
          ›
        </text>
        <text fg={colors.text}>{model.label}</text>
      </box>
      <box flexShrink={1} overflow="hidden">
        <text fg={colors.textMuted} wrapMode="none">
          {cwd}
        </text>
      </box>
    </box>
  );
}
