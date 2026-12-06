import { type CapturedFrame, RGBA } from "@opentui/core";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";
import { App } from "../src/app";
import { createMemoryHistoryStore } from "../src/lib/history";
import {
  createMemoryPreferencesStore,
  type Preferences,
} from "../src/lib/preferences";
import { createMemoryProjectSettings } from "../src/lib/project-settings";
import {
  createFakeServer,
  type FakeServer,
  type FakeServerOptions,
} from "./fake-server";

const ESCAPE_TIMEOUT_MS = 60;

export type RenderAppOptions = {
  width?: number;
  height?: number;
  /** Working directory shown in the status bar (fixed so frames are stable). */
  cwd?: string;
  preferences?: Preferences;
  /** Project directory for @mentions. */
  root?: string;
  /** Starting route, e.g. `/sessions/abc`. */
  route?: string;
  /** Configures the fake API server that stands in for @nightcode/server. */
  server?: FakeServerOptions;
  /** Permission rules, e.g. `["bash(ls)"]`; nothing is allowed by default. */
  allow?: string[];
  deny?: string[];
  /** Earlier prompts for ↑/↓. */
  history?: string[];
};

/** Polling interval and limit for `waitFor`. */
const WAIT_STEP_MS = 10;
const WAIT_TIMEOUT_MS = 2000;

/** Render the full app into an in-memory terminal. */
export async function renderApp({
  width = 100,
  height = 30,
  preferences = {},
  cwd = "~/projects/nightcode",
  root,
  route,
  server: serverOptions,
  allow,
  deny,
  history: initialHistory,
}: RenderAppOptions = {}) {
  const store = createMemoryPreferencesStore(preferences);
  const projectSettings = createMemoryProjectSettings({ allow, deny });
  const history = createMemoryHistoryStore(initialHistory);
  // Every request the app makes goes to the fake server, never the network.
  const server: FakeServer = createFakeServer(serverOptions);
  const realFetch = globalThis.fetch;
  globalThis.fetch = server.fetch;
  const prompts: string[] = [];
  let exitCount = 0;

  const setup = await testRender(
    <App
      cwd={cwd}
      root={root}
      initialEntries={route ? [route] : undefined}
      preferences={store}
      projectSettings={projectSettings}
      history={history}
      onExit={() => {
        exitCount++;
      }}
      onPrompt={(text) => prompts.push(text)}
    />,
    { width, height, exitOnCtrlC: false },
  );

  /** Let React commit and the renderer paint. */
  const settle = async () => {
    await act(async () => {
      await setup.flush();
    });
    await setup.renderOnce();
  };

  /** Run an interaction inside act(), then paint. */
  const step = async (interaction: () => unknown) => {
    await act(async () => {
      await interaction();
    });
    await settle();
  };

  /** Escape is only recognised after the input parser's ambiguity timeout. */
  const pressEscape = async () => {
    await step(async () => {
      setup.mockInput.pressEscape();
      await Bun.sleep(ESCAPE_TIMEOUT_MS);
    });
  };

  /** Screen position of the first cell containing `text`. */
  const locate = (text: string): { x: number; y: number } => {
    const rows = setup.captureCharFrame().split("\n");
    for (let y = 0; y < rows.length; y++) {
      const x = rows[y]!.indexOf(text);
      if (x !== -1) {
        return { x, y };
      }
    }
    throw new Error(`"${text}" is not on screen`);
  };

  /** Keep letting async work (fetches, streams) land until `check` passes. */
  const waitFor = async (
    check: () => boolean,
    what = "condition",
    timeoutMs = WAIT_TIMEOUT_MS,
  ) => {
    const deadline = Date.now() + timeoutMs;
    while (!check()) {
      if (Date.now() > deadline) {
        throw new Error(
          `Timed out waiting for ${what}. Screen:
${setup.captureCharFrame()}`,
        );
      }
      await step(() => Bun.sleep(WAIT_STEP_MS));
    }
  };

  /** Wait until `text` is on screen. */
  const waitForText = (text: string, timeoutMs?: number) =>
    waitFor(
      () => setup.captureCharFrame().includes(text),
      `"${text}"`,
      timeoutMs,
    );

  await settle();

  return {
    ...setup,
    store,
    prompts,
    projectSettings,
    history,
    server,
    waitFor,
    waitForText,
    get exitCount() {
      return exitCount;
    },
    settle,
    step,
    dispose: async () => {
      await act(async () => {
        await setup.dispose();
      });
      globalThis.fetch = realFetch;
    },
    pressEscape,
    locate,
    frame: () => setup.captureCharFrame(),
    /** Text of rows painted with `hex` as background (e.g. the selection color). */
    rowsWithBackground: (hex: string) =>
      rowsWithBackground(setup.captureSpans(), hex),
  };
}

function rowsWithBackground(frame: CapturedFrame, hex: string): string[] {
  const target = RGBA.fromHex(hex);
  return frame.lines
    .map((line) =>
      line.spans
        .filter((span) => span.bg.equals(target))
        .map((span) => span.text)
        .join("")
        .trim(),
    )
    .filter((text) => text.length > 0);
}
