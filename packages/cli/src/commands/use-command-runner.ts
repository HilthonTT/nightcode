import { useApp, useDialog, useSession, useToast } from "../providers";
import type { Command } from "./types";

/**
 * Returns a function that runs a command with the app's services. A failing
 * command (sync throw or rejected promise) shows an error toast instead of
 * crashing the app.
 */
export function useCommandRunner(): (command: Command) => void {
  const { exit } = useApp();
  const toast = useToast();
  const dialog = useDialog();
  const session = useSession();

  const reportFailure = (command: Command, error: unknown) => {
    const reason = error instanceof Error ? error.message : String(error);
    toast.show({
      variant: "error",
      message: `/${command.name} failed: ${reason}`,
    });
  };

  return (command) => {
    try {
      const result = command.action?.({ exit, toast, dialog, session });
      if (result instanceof Promise) {
        result.catch((error: unknown) => reportFailure(command, error));
      }
    } catch (error) {
      reportFailure(command, error);
    }
  };
}
