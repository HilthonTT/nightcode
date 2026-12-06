import { TextAttributes } from "@opentui/core";
import { useApp, usePromptConfig, useTheme } from "../providers";

/**
 * Mode › model · effort on the left; usage (in a session) and the working
 * directory on the right.
 */
export function StatusBar({ extra }: { extra?: string }) {
  const { colors } = useTheme();
  const { agent, model, effectiveEffort } = usePromptConfig();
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
        {effectiveEffort && (
          <text fg={colors.textMuted}>· {effectiveEffort}</text>
        )}
      </box>
      <box flexDirection="row" gap={2} flexShrink={1} overflow="hidden">
        {extra && (
          <text fg={colors.textMuted} wrapMode="none" flexShrink={0}>
            {extra}
          </text>
        )}
        <text fg={colors.textMuted} wrapMode="none">
          {cwd}
        </text>
      </box>
    </box>
  );
}
