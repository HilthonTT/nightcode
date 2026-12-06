import { type ErrorInfo, useState } from "react";
import {
  createMemoryRouter,
  Outlet,
  type RouteObject,
  RouterProvider,
} from "react-router";
import { ErrorBoundary } from "./components/error-boundary";
import type { HistoryStore } from "./lib/history";
import { displayPath } from "./lib/paths";
import type { PreferencesStore } from "./lib/preferences";
import type { ProjectSettingsStore } from "./lib/project-settings";
import { AppProviders, useTheme } from "./providers";
import { Home } from "./screens/home";
import { NewSession } from "./screens/new-session";
import { Session } from "./screens/session";

type AppProps = {
  preferences: PreferencesStore;
  onExit: () => void;
  /** Told about every prompt the user sends. */
  onPrompt?: (text: string) => void;
  /** Told about render errors caught by the error boundary. */
  onError?: (error: unknown, info: ErrorInfo) => void;
  /** Working directory shown in the status bar. Defaults to process.cwd(). */
  cwd?: string;
  /** Project directory for @mentions. Defaults to process.cwd(). */
  root?: string;
  /** Starting route(s), e.g. `["/sessions/abc"]`. Defaults to home. */
  initialEntries?: string[];
  /** Prompt history; defaults to ~/.nightcode/history.json. */
  history?: HistoryStore;
  /** Permission rules; defaults to <root>/.nightcode/settings.json. */
  projectSettings?: ProjectSettingsStore;
};

export function App({
  preferences,
  onExit,
  onPrompt,
  onError,
  cwd = displayPath(process.cwd()),
  root = process.cwd(),
  initialEntries,
  history,
  projectSettings,
}: AppProps) {
  // Providers live inside the router so dialogs and commands can navigate.
  const [router] = useState(() =>
    createMemoryRouter(
      routes(
        <AppProviders
          preferences={preferences}
          onExit={onExit}
          onPrompt={onPrompt}
          cwd={cwd}
          root={root}
          history={history}
          projectSettings={projectSettings}
        >
          <Screen />
        </AppProviders>,
      ),
      { initialEntries },
    ),
  );

  return (
    <ErrorBoundary onExit={onExit} onError={onError}>
      <RouterProvider router={router} />
    </ErrorBoundary>
  );
}

function routes(layout: React.ReactNode): RouteObject[] {
  return [
    {
      path: "/",
      element: layout,
      children: [
        { index: true, element: <Home /> },
        { path: "sessions/new", element: <NewSession /> },
        { path: "sessions/:id", element: <Session /> },
      ],
    },
  ];
}

/** Full-screen themed background around the current route. */
function Screen() {
  const { colors } = useTheme();
  return (
    <box backgroundColor={colors.background} width="100%" height="100%">
      <Outlet />
    </box>
  );
}
