import { type CapturedFrame, RGBA } from "@opentui/core";
import { testRender } from "@opentui/react/test-utils";
import { act } from "react";
import { App } from "../src/app";
import {
  createMemoryPreferencesStore,
  type Preferences,
} from "../src/lib/preferences";

const ESCAPE_TIMEOUT_MS = 60;

export type RenderAppOptions = {
  width?: number;
  height?: number;
  /** Working directory shown in the status bar (fixed so frames are stable). */
  cwd?: string;
  preferences?: Preferences;
};

/** Render the full app into an in-memory terminal. */
export async function renderApp({
  width = 100,
  height = 30,
  preferences = {},
  cwd = "~/projects/nightcode",
}: RenderAppOptions = {}) {
  const store = createMemoryPreferencesStore(preferences);
  const prompts: string[] = [];
  let exitCount = 0;

  const setup = await testRender(
    <App
      cwd={cwd}
      preferences={store}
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

  await settle();

  return {
    ...setup,
    store,
    prompts,
    get exitCount() {
      return exitCount;
    },
    settle,
    step,
    dispose: () =>
      act(async () => {
        await setup.dispose();
      }),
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
