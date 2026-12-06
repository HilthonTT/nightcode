import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { testRender } from "@opentui/react/test-utils";
import { act, useEffect } from "react";
import { MemoryRouter } from "react-router";
import type { Command } from "../src/commands";
import { useCommandRunner } from "../src/commands";
import { ErrorBoundary } from "../src/components/error-boundary";
import { createMemoryPreferencesStore } from "../src/lib/preferences";
import { AppProviders } from "../src/providers";

function Broken(): never {
  throw new Error("render exploded");
}

/** Runs `command` once, the way the prompt would. */
function RunOnMount({ command }: { command: Command }) {
  const run = useCommandRunner();
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once on mount
  useEffect(() => run(command), []);
  return null;
}

type Setup = Awaited<ReturnType<typeof testRender>>;
let setup: Setup | undefined;

async function render(node: React.ReactNode) {
  setup = await testRender(node, { width: 80, height: 20, exitOnCtrlC: false });
  await act(async () => {
    await setup!.flush();
  });
  await setup.renderOnce();
  return setup;
}

afterEach(async () => {
  await act(async () => {
    await setup?.dispose();
  });
  setup = undefined;
});

describe("error boundary", () => {
  // React logs caught render errors; keep the test output readable.
  let consoleError: ReturnType<typeof spyOn>;
  beforeEach(() => {
    consoleError = spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => consoleError.mockRestore());

  test("shows the error and quits on q", async () => {
    let exits = 0;
    const errors: unknown[] = [];
    const { captureCharFrame, mockInput, renderOnce } = await render(
      <ErrorBoundary onExit={() => exits++} onError={(e) => errors.push(e)}>
        <Broken />
      </ErrorBoundary>,
    );

    const frame = captureCharFrame();
    expect(frame).toContain("unexpected error");
    expect(frame).toContain("render exploded");
    expect(errors).toHaveLength(1);

    await act(async () => {
      mockInput.pressKey("q");
    });
    await renderOnce();
    expect(exits).toBe(1);
  });
});

describe("command runner", () => {
  async function runCommand(command: Command) {
    const { captureCharFrame, renderOnce } = await render(
      <MemoryRouter>
        <AppProviders
          preferences={createMemoryPreferencesStore()}
          onExit={() => {}}
        >
          <RunOnMount command={command} />
        </AppProviders>
      </MemoryRouter>,
    );
    await act(async () => {
      await Bun.sleep(0);
    });
    await renderOnce();
    return captureCharFrame();
  }

  test("a command that throws shows an error toast", async () => {
    const frame = await runCommand({
      name: "boom",
      description: "",
      action: () => {
        throw new Error("sync failure");
      },
    });
    expect(frame).toContain("/boom failed: sync failure");
  });

  test("a command that rejects shows an error toast", async () => {
    const frame = await runCommand({
      name: "later",
      description: "",
      action: async () => {
        throw new Error("async failure");
      },
    });
    expect(frame).toContain("/later failed: async failure");
  });
});
