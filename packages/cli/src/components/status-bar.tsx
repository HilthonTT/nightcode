import { TextAttributes } from "@opentui/core";
import { useTheme } from "../providers";

type StatusBarProps = {
  agent?: string;
  model?: string;
};

export function StatusBar({
  agent = "Build",
  model = "opus-4-6",
}: StatusBarProps) {
  const { colors } = useTheme();

  return (
    <box flexDirection="row" gap={1}>
      <text fg={colors.primary}>{agent}</text>
      <text attributes={TextAttributes.DIM} fg={colors.dimSeparator}>
        ›
      </text>
      <text fg={colors.text}>{model}</text>
    </box>
  );
}
