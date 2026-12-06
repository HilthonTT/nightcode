import { TextAttributes } from "@opentui/core";
import { type SessionMessage, useSession, useTheme } from "../providers";
import { SplitBorderChars } from "./ui/borders";

/** The conversation so far, newest at the bottom and kept in view. */
export function Transcript() {
  const { messages } = useSession();

  return (
    <scrollbox flexGrow={1} stickyScroll stickyStart="bottom" paddingX={2}>
      <box flexDirection="column" gap={1} paddingY={1}>
        {messages.map((message) => (
          <MessageView key={message.id} message={message} />
        ))}
      </box>
    </scrollbox>
  );
}

function MessageView({ message }: { message: SessionMessage }) {
  const { colors } = useTheme();

  if (message.kind === "notice") {
    return (
      <box flexDirection="row" gap={1} paddingLeft={1}>
        <text fg={colors.info}>●</text>
        <text fg={colors.textMuted} wrapMode="word" flexShrink={1}>
          {message.text}
        </text>
      </box>
    );
  }

  const accent = colors[message.agent.colorKey];
  return (
    <box
      border={["left"]}
      borderColor={accent}
      customBorderChars={SplitBorderChars}
    >
      <box
        backgroundColor={colors.surface}
        paddingX={2}
        paddingY={1}
        flexDirection="column"
        gap={1}
      >
        <text fg={colors.text} wrapMode="word">
          {message.text}
        </text>
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          {message.agent.label} · {message.model.label}
        </text>
      </box>
    </box>
  );
}
