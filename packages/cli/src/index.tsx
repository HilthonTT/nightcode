import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "./app";
import { createFilePreferencesStore } from "./lib/preferences";

const renderer = await createCliRenderer({
  targetFps: 60,
  // ctrl+c is routed through the keyboard layers instead (see KeyboardLayerProvider).
  exitOnCtrlC: false,
});

let shuttingDown = false;

/**
 * Restore the terminal (raw mode, mouse capture, alternate screen) and only
 * then end the process, printing `error` to the normal screen if there is one.
 */
function shutdown(code: number, error?: unknown): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  try {
    renderer.destroy();
  } catch {
    // Already torn down; still exit below.
  }
  void renderer.closed
    .catch(() => {})
    .finally(() => {
      if (error !== undefined) {
        console.error("nightcode crashed:", error);
      }
      process.exit(code);
    });
}

// Errors outside React rendering (event handlers, timers, promises) would
// otherwise kill the process with the terminal still in raw mode.
process.on("uncaughtException", (error) => shutdown(1, error));
process.on("unhandledRejection", (reason) => shutdown(1, reason));
process.on("SIGTERM", () => shutdown(0));

createRoot(renderer).render(
  <App preferences={createFilePreferencesStore()} onExit={() => shutdown(0)} />,
);
