import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/** What commands like /undo and /compact can do to the open session. */
export type SessionActions = {
  /** Summarizes the conversation so far to free up context. */
  compact: () => Promise<void>;
  /** Restores the files the last turn changed; returns their paths. */
  undo: () => Promise<string[]>;
};

type SessionActionsContextValue = {
  actions: SessionActions | null;
  setActions: (actions: SessionActions | null) => void;
};

const SessionActionsContext = createContext<SessionActionsContextValue | null>(
  null,
);

export function SessionActionsProvider({ children }: { children: ReactNode }) {
  const [actions, setActions] = useState<SessionActions | null>(null);
  const value = useMemo(() => ({ actions, setActions }), [actions]);
  return (
    <SessionActionsContext.Provider value={value}>
      {children}
    </SessionActionsContext.Provider>
  );
}

function useSessionActionsContext() {
  const value = useContext(SessionActionsContext);
  if (!value) {
    throw new Error(
      "Session actions must be used within a SessionActionsProvider",
    );
  }
  return value;
}

/** The open session's actions, or null outside a session. */
export const useSessionActions = () => useSessionActionsContext().actions;

/** Offers `actions` to commands while the calling component is mounted. */
export function useProvideSessionActions(actions: SessionActions) {
  const { setActions } = useSessionActionsContext();
  useEffect(() => {
    setActions(actions);
    return () => setActions(null);
  }, [actions, setActions]);
}
