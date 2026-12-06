import { createContext, type ReactNode, useContext, useMemo } from "react";
import type { HistoryStore } from "../lib/history";
import type { ProjectSettingsStore } from "../lib/project-settings";

export type AppContextValue = {
  /** Tear down the renderer and quit. */
  exit: () => void;
  /** Working directory to show the user (home shortened to ~). */
  cwd: string;
  /** Absolute project directory: root for @mentions and local tools. */
  root: string;
  /** Told about every prompt the user sends (for embedding and tests). */
  onPrompt: (text: string) => void;
  /** Prompts sent before, for ↑/↓ recall. */
  history: HistoryStore;
  /** `.nightcode/settings.json` of the project (permission rules). */
  projectSettings: ProjectSettingsStore;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({
  children,
  exit,
  cwd,
  root,
  onPrompt,
  history,
  projectSettings,
}: AppContextValue & { children: ReactNode }) {
  const value = useMemo(
    () => ({ exit, cwd, root, onPrompt, history, projectSettings }),
    [exit, cwd, root, onPrompt, history, projectSettings],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error("useApp must be used within an AppContextProvider");
  }
  return value;
}
