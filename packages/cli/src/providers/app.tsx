import { createContext, type ReactNode, useContext, useMemo } from "react";

export type AppContextValue = {
  /** Tear down the renderer and quit. */
  exit: () => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppContextProvider({
  children,
  exit,
}: AppContextValue & { children: ReactNode }) {
  const value = useMemo(() => ({ exit }), [exit]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error("useApp must be used within an AppContextProvider");
  }
  return value;
}
