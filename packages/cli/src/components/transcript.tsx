import type { ReactNode } from "react";
import { agentModeOf } from "../config/agents";
import { modelLabel } from "../config/models";
import type { Message } from "../hooks/use-chat";
import { isHiddenNote } from "../lib/notes";
import {
  BotMessage,
  ErrorMessage,
  SummaryMessage,
  UserMessage,
} from "./messages";

type TranscriptProps = {
  messages: readonly Message[];
  error?: string;
  /** Extra content after the messages, e.g. a pending prompt. */
  children?: ReactNode;
};

/** The conversation so far, newest at the bottom and kept in view. */
export function Transcript({ messages, error, children }: TranscriptProps) {
  return (
    <scrollbox flexGrow={1} stickyScroll stickyStart="bottom" paddingX={2}>
      <box flexDirection="column" gap={1} paddingY={1}>
        {messages.map((message) => (
          <ChatMessage key={message.id} message={message} />
        ))}
        {children}
        {error && <ErrorMessage message={error} />}
      </box>
    </scrollbox>
  );
}

function ChatMessage({ message }: { message: Message }) {
  const agent = agentModeOf(message.metadata?.mode);

  if (message.role === "user") {
    const text = message.parts
      .filter((part) => part.type === "text" && !isHiddenNote(part.text))
      .map((part) => (part.type === "text" ? part.text : ""))
      .join("");
    if (message.metadata?.summary) {
      return <SummaryMessage text={text} />;
    }
    return <UserMessage text={text} agent={agent} />;
  }

  return (
    <BotMessage
      parts={message.parts}
      agent={agent}
      model={modelLabel(message.metadata?.model)}
      durationMs={message.metadata?.durationMs}
    />
  );
}
