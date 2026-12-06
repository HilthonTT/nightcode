import { useTheme } from "../providers";

/** Large logo and tagline for the empty home screen. */
export function Header() {
  const { colors } = useTheme();

  return (
    <box flexDirection="column" alignItems="center" gap={1}>
      <box flexDirection="row" alignItems="center" gap={1}>
        <ascii-font font="tiny" text="Night" color={colors.textMuted} />
        <ascii-font font="tiny" text="Code" color={colors.text} />
      </box>
      <text fg={colors.textMuted}>Your AI coding agent, in the terminal</text>
    </box>
  );
}

/** One-line title bar shown above a conversation. */
export function CompactHeader() {
  const { colors } = useTheme();

  return (
    <box
      flexDirection="row"
      justifyContent="space-between"
      paddingX={2}
      paddingTop={1}
      flexShrink={0}
    >
      <text selectable={false}>
        <span fg={colors.textMuted}>night</span>
        <b fg={colors.text}>code</b>
      </text>
      <text selectable={false} fg={colors.textMuted}>
        <span fg={colors.text}>/new</span> start over
      </text>
    </box>
  );
}
