import { createContext, type ReactNode, useContext, useMemo } from "react";

export type AppContextValue = {
  /** Tear down the renderer and quit. */
  exit: () => void;
  /** Working directory to show the user (home shortened to ~). */
  cwd: string;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({
  children,
  exit,
  cwd,
}: AppContextValue & { children: ReactNode }) {
  const value = useMemo(() => ({ exit, cwd }), [exit, cwd]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error("useApp must be used within an AppContextProvider");
  }
  return value;
}
