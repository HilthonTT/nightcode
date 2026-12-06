import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
  /** Quits the app; offered to the user from the fallback screen. */
  onExit: () => void;
  onError?: (error: unknown, info: ErrorInfo) => void;
};

type ErrorBoundaryState = { error: unknown };

/**
 * Last line of defence for render errors. Shows the error instead of
 * unmounting everything, and keeps the renderer alive so the terminal can be
 * restored properly when the user quits.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError?.(error, info);
  }

  override render() {
    if (this.state.error !== null) {
      return (
        <CrashScreen error={this.state.error} onExit={this.props.onExit} />
      );
    }
    return this.props.children;
  }
}

// Fixed colors: the theme provider may be what crashed.
const ERROR_COLOR = "#E74C5E";
const TEXT_COLOR = "#E1E1E1";
const MUTED_COLOR = "#8A8A8A";

function CrashScreen({
  error,
  onExit,
}: {
  error: unknown;
  onExit: () => void;
}) {
  // Any of these keys quits; the keyboard layers may be gone.
  useKeyboard((key) => {
    if (
      key.name === "q" ||
      key.name === "escape" ||
      key.name === "return" ||
      (key.ctrl && key.name === "c")
    ) {
      key.preventDefault();
      onExit();
    }
  });

  const message = error instanceof Error ? error.message : String(error);
  const stack =
    error instanceof Error && error.stack
      ? error.stack.split("\n").slice(1, 5).join("\n")
      : "";

  return (
    <box width="100%" height="100%" padding={2} flexDirection="column" gap={1}>
      <text fg={ERROR_COLOR} attributes={TextAttributes.BOLD}>
        nightcode hit an unexpected error
      </text>
      <text fg={TEXT_COLOR} wrapMode="word" width="100%">
        {message}
      </text>
      {stack && (
        <text fg={MUTED_COLOR} attributes={TextAttributes.DIM}>
          {stack}
        </text>
      )}
      <text fg={MUTED_COLOR}>Press q, Enter or Esc to quit.</text>
    </box>
  );
}
