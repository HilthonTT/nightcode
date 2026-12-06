import { createCliRenderer } from "@opentui/core";
import { createRoot } from "@opentui/react";
import { App } from "./app";
import { createFilePreferencesStore } from "./lib/preferences";

const renderer = await createCliRenderer({
  targetFps: 60,
  // ctrl+c is routed through the keyboard layers instead (see KeyboardLayerProvider).
  exitOnCtrlC: false,
});

let exiting = false;
const exit = () => {
  if (exiting) {
    return;
  }
  exiting = true;
  renderer.destroy();
  // Wait for the terminal to be restored before the process goes away.
  void renderer.closed.finally(() => process.exit(0));
};

createRoot(renderer).render(
  <App preferences={createFilePreferencesStore()} onExit={exit} />,
);
