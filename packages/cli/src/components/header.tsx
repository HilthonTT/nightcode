import { useTheme } from "../providers";

export function Header() {
  const { colors } = useTheme();

  return (
    <box
      flexDirection="row"
      justifyContent="center"
      alignItems="center"
      gap={1}
    >
      <ascii-font font="tiny" text="Night" color={colors.textMuted} />
      <ascii-font font="tiny" text="Code" color={colors.text} />
    </box>
  );
}
