import type { ReactNode } from "react";
import { usePromptConfig, useTheme } from "../providers";
import { ApprovalPrompt } from "./approval-prompt";
import { CompactHeader } from "./header";
import { InputBar } from "./input-bar";
import { Spinner } from "./spinner";
import { KeyHints } from "./ui/key-hints";

type SessionShellProps = {
  /** The transcript. */
  children?: ReactNode;
  onSubmit: (text: string) => unknown;
  inputDisabled?: boolean;
  /** A reply is on its way; shows a spinner under the prompt. */
  busy?: boolean;
  /** Esc stops the reply (shown as a hint while busy). */
  interruptible?: boolean;
  /** What the spinner says (default "Working"). */
  busyLabel?: string;
  /** Usage shown in the status bar, e.g. "12% context · 34 credits". */
  status?: string;
};

/** Conversation layout: title bar, transcript, and the prompt docked below. */
export function SessionShell({
  children,
  onSubmit,
  inputDisabled = false,
  busy = false,
  interruptible = false,
  busyLabel = "Working",
  status,
}: SessionShellProps) {
  const { colors } = useTheme();
  const { agent } = usePromptConfig();

  const activity = busy ? (
    <box flexDirection="row" gap={1}>
      <Spinner color={colors[agent.colorKey]} />
      <text selectable={false} fg={colors.textMuted}>
        {busyLabel}
      </text>
      {interruptible && (
        <KeyHints hints={[{ keys: "esc", label: "interrupt" }]} />
      )}
    </box>
  ) : undefined;

  return (
    <box flexDirection="column" width="100%" height="100%">
      <CompactHeader />
      <box flexDirection="column" flexGrow={1} flexShrink={1}>
        {children}
      </box>
      <box
        flexDirection="column"
        width="100%"
        paddingX={2}
        paddingBottom={1}
        gap={1}
        flexShrink={0}
      >
        <ApprovalPrompt />
        <InputBar
          onSubmit={onSubmit}
          disabled={inputDisabled}
          activity={activity}
          status={status}
        />
      </box>
    </box>
  );
}
