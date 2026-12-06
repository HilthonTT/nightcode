import type { ReactNode } from "react";
import { useTheme } from "../../providers";

/** A note from nightcode itself (not the agent), shown in the conversation. */
export function Notice({ children }: { children: ReactNode }) {
  const { colors } = useTheme();

  return (
    <box paddingLeft={3}>
      <text fg={colors.info} wrapMode="word">
        {children}
      </text>
    </box>
  );
}
