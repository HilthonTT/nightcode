import { useApp, useDialog, useToast } from "../providers";
import type { Command } from "./types";

/** Returns a function that runs a command with the app's services. */
export function useCommandRunner(): (command: Command) => void {
  const { exit } = useApp();
  const toast = useToast();
  const dialog = useDialog();

  return (command) => {
    const result = command.action?.({ exit, toast, dialog });
    if (result instanceof Promise) {
      result.catch((error: unknown) => {
        toast.show({
          variant: "error",
          message: `/${command.name} failed: ${error instanceof Error ? error.message : String(error)}`,
        });
      });
    }
  };
}
