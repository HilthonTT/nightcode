import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { previewLocalTool, type ToolPreview } from "../lib/local-tools";
import { alwaysRuleFor, decide } from "../lib/permissions";
import { useApp } from "./app";

/** How the user answered an approval prompt. */
export type ApprovalChoice = "once" | "always" | "deny";

export type ApprovalRequest = {
  id: number;
  toolName: string;
  input: unknown;
  preview?: ToolPreview;
};

export type PermissionsContextValue = {
  /** The tool call waiting for the user, if any. */
  current: ApprovalRequest | null;
  /**
   * Resolves true if the call may run: allowed by a rule, or approved by the
   * user. Aborting `signal` withdraws the question (resolves false).
   */
  approve: (
    toolName: string,
    input: unknown,
    signal?: AbortSignal,
  ) => Promise<boolean>;
  answer: (choice: ApprovalChoice) => void;
};

const PermissionsContext = createContext<PermissionsContextValue | null>(null);

type Pending = ApprovalRequest & { resolve: (allowed: boolean) => void };

/** Edits approved with "always" are allowed for the rest of the run only. */
const SESSION_ONLY_TOOLS = new Set(["writeFile", "editFile"]);

export function PermissionsProvider({ children }: { children: ReactNode }) {
  const { projectSettings } = useApp();
  const [queue, setQueue] = useState<readonly Pending[]>([]);
  const queueRef = useRef<Pending[]>([]);
  const sessionAllow = useRef<string[]>([]);
  const nextId = useRef(1);

  const commit = useCallback((next: Pending[]) => {
    queueRef.current = next;
    setQueue(next);
  }, []);

  const approve = useCallback<PermissionsContextValue["approve"]>(
    async (toolName, input, signal) => {
      const saved = projectSettings.rules();
      const decision = decide(
        { allow: [...saved.allow, ...sessionAllow.current], deny: saved.deny },
        toolName,
        input,
      );
      if (decision !== "ask") {
        return decision === "allow";
      }
      const preview = await previewLocalTool(toolName, input);
      // Nothing to approve: let the tool run and report its own error.
      if (preview?.kind === "error") {
        return true;
      }
      if (signal?.aborted) {
        return false;
      }
      return new Promise<boolean>((resolve) => {
        const id = nextId.current++;
        const withdraw = () => {
          commit(queueRef.current.filter((p) => p.id !== id));
          resolve(false);
        };
        signal?.addEventListener("abort", withdraw, { once: true });
        commit([
          ...queueRef.current,
          {
            id,
            toolName,
            input,
            preview,
            resolve: (allowed) => {
              signal?.removeEventListener("abort", withdraw);
              resolve(allowed);
            },
          },
        ]);
      });
    },
    [projectSettings, commit],
  );

  const answer = useCallback(
    (choice: ApprovalChoice) => {
      const [first, ...rest] = queueRef.current;
      if (!first) {
        return;
      }
      if (choice === "always") {
        const rule = alwaysRuleFor(first.toolName, first.input);
        if (SESSION_ONLY_TOOLS.has(first.toolName)) {
          sessionAllow.current.push(...SESSION_ONLY_TOOLS);
        } else {
          projectSettings.allow(rule);
        }
      }
      commit(rest);
      first.resolve(choice !== "deny");
    },
    [projectSettings, commit],
  );

  const value = useMemo<PermissionsContextValue>(
    () => ({ current: queue[0] ?? null, approve, answer }),
    [queue, approve, answer],
  );

  return (
    <PermissionsContext.Provider value={value}>
      {children}
    </PermissionsContext.Provider>
  );
}

export function usePermissions(): PermissionsContextValue {
  const value = useContext(PermissionsContext);
  if (!value) {
    throw new Error("usePermissions must be used within a PermissionsProvider");
  }
  return value;
}
