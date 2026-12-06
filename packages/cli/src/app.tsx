import type { ErrorInfo } from "react";
import { ErrorBoundary } from "./components/error-boundary";
import { CompactHeader, Header } from "./components/header";
import { InputBar } from "./components/input-bar";
import { Transcript } from "./components/transcript";
import { displayPath } from "./lib/paths";
import type { PreferencesStore } from "./lib/preferences";
import { AppProviders, useSession, useTheme } from "./providers";
import { THEMES } from "./theme";

type AppProps = {
  preferences: PreferencesStore;
  onExit: () => void;
  /** Receives prompts the user submits. */
  onPrompt?: (text: string) => void;
  /** Told about render errors caught by the error boundary. */
  onError?: (error: unknown, info: ErrorInfo) => void;
  /** Working directory shown in the status bar. Defaults to process.cwd(). */
  cwd?: string;
};

export function App({
  preferences,
  onExit,
  onPrompt = () => {},
  onError,
  cwd = displayPath(process.cwd()),
}: AppProps) {
  return (
    <ErrorBoundary onExit={onExit} onError={onError}>
      <AppProviders preferences={preferences} onExit={onExit} cwd={cwd}>
        <AppShell onPrompt={onPrompt} />
      </AppProviders>
    </ErrorBoundary>
  );
}

/**
 * Two layouts around one prompt: an empty home screen with the prompt
 * centered under the logo, and a conversation with the transcript above and
 * the prompt docked at the bottom. The prompt stays the same element in both
 * (same position in the tree), so it keeps focus when the layout switches.
 */
function AppShell({ onPrompt }: { onPrompt: (text: string) => void }) {
  const { colors } = useTheme();
  const session = useSession();
  const hasConversation = session.messages.length > 0;

  const handleSubmit = (text: string) => {
    session.addPrompt(text);
    onPrompt(text);
  };

  return (
    <box
      flexDirection="column"
      backgroundColor={colors.background}
      width="100%"
      height="100%"
    >
      {hasConversation ? (
        <box key="top" flexDirection="column" flexGrow={1} flexShrink={1}>
          <CompactHeader />
          <Transcript />
        </box>
      ) : (
        <box
          key="top"
          flexGrow={1}
          flexShrink={1}
          justifyContent="flex-end"
          alignItems="center"
          paddingBottom={2}
        >
          <Header />
        </box>
      )}
      <box key="prompt" width="100%" paddingX={2} flexShrink={0}>
        <InputBar onSubmit={handleSubmit} />
      </box>
      <box
        key="bottom"
        flexGrow={hasConversation ? 0 : 1}
        flexShrink={1}
        height={hasConversation ? 1 : undefined}
        alignItems="center"
        paddingTop={hasConversation ? 0 : 2}
      >
        {!hasConversation && <Tip />}
      </box>
    </box>
  );
}

function Tip() {
  const { colors } = useTheme();
  return (
    <text selectable={false} fg={colors.textMuted}>
      <span fg={colors.planMode}>Tip</span> Pick one of {THEMES.length} color
      themes with <span fg={colors.text}>/theme</span>
    </text>
  );
}
