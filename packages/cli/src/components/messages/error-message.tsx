import { useTheme } from "../../providers";
import { PromptBorderChars } from "../ui/borders";

/** A failed request, shown inline in the conversation. */
export function ErrorMessage({ message }: { message: string }) {
  const { colors } = useTheme();

  return (
    <box
      width="100%"
      border={["left"]}
      borderColor={colors.error}
      customBorderChars={PromptBorderChars}
    >
      <box
        width="100%"
        paddingX={2}
        paddingY={1}
        backgroundColor={colors.surface}
      >
        <text fg={colors.textMuted} wrapMode="word">
          {message}
        </text>
      </box>
    </box>
  );
}
