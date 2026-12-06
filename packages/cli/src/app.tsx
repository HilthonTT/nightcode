import type { ErrorInfo } from "react";
import { ErrorBoundary } from "./components/error-boundary";
import { Header } from "./components/header";
import { InputBar } from "./components/input-bar";
import type { PreferencesStore } from "./lib/preferences";
import { AppProviders, useTheme } from "./providers";

type AppProps = {
  preferences: PreferencesStore;
  onExit: () => void;
  /** Receives prompts the user submits. */
  onPrompt?: (text: string) => void;
  /** Told about render errors caught by the error boundary. */
  onError?: (error: unknown, info: ErrorInfo) => void;
};

export function App({
  preferences,
  onExit,
  onPrompt = () => {},
  onError,
}: AppProps) {
  return (
    <ErrorBoundary onExit={onExit} onError={onError}>
      <AppProviders preferences={preferences} onExit={onExit}>
        <AppShell onPrompt={onPrompt} />
      </AppProviders>
    </ErrorBoundary>
  );
}

function AppShell({ onPrompt }: { onPrompt: (text: string) => void }) {
  const { colors } = useTheme();

  return (
    <box
      alignItems="center"
      justifyContent="center"
      backgroundColor={colors.background}
      width="100%"
      height="100%"
      gap={2}
    >
      <Header />
      <box width="100%" paddingX={2}>
        <InputBar onSubmit={onPrompt} />
      </box>
    </box>
  );
}
