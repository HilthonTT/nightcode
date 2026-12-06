import type { AgentMode } from "../../config/agents";
import { useTheme } from "../../providers";
import { PromptBorderChars } from "../ui/borders";

type UserMessageProps = {
  text: string;
  agent: AgentMode;
};

/** A prompt the user sent, edged in the color of its agent mode. */
export function UserMessage({ text, agent }: UserMessageProps) {
  const { colors } = useTheme();

  return (
    <box
      width="100%"
      border={["left"]}
      borderColor={colors[agent.colorKey]}
      customBorderChars={PromptBorderChars}
    >
      <box
        width="100%"
        paddingX={2}
        paddingY={1}
        backgroundColor={colors.surface}
      >
        <text fg={colors.text} wrapMode="word">
          {text}
        </text>
      </box>
    </box>
  );
}
