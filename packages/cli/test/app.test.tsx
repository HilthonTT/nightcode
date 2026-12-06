import { afterEach, describe, expect, test } from "bun:test";
import { findTheme, THEMES } from "../src/theme";
import { renderApp } from "./helpers";

type App = Awaited<ReturnType<typeof renderApp>>;
let app: App | undefined;

async function start(options?: Parameters<typeof renderApp>[0]) {
  app = await renderApp(options);
  return app;
}

afterEach(async () => {
  await app?.dispose();
  app = undefined;
});

/** Rows highlighted with the current theme's selection color. */
function selectedRows(app: App, themeName = "Nightfox") {
  return app.rowsWithBackground(findTheme(themeName)!.colors.selection);
}

describe("prompt", () => {
  test("renders the header, placeholder and status bar", async () => {
    const app = await start();
    const frame = app.frame();
    expect(frame).toContain("Ask anything");
    expect(frame).toContain("Build › opus-5-5");
  });

  test("submitting text calls onPrompt and clears the prompt", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("hello world"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.prompts).toEqual(["hello world"]);
    expect(app.frame()).toContain("Ask anything");
  });

  test("blank input is not submitted", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("   "));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.prompts).toEqual([]);
  });
});

describe("command menu", () => {
  test("opens on '/', moves with arrows and filters by prefix", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/"));
    expect(selectedRows(app)[0]).toStartWith("/new");

    await app.step(() => app.mockInput.pressArrow("down"));
    expect(selectedRows(app)[0]).toStartWith("/agents");

    await app.step(() => app.mockInput.typeText("lo"));
    const frame = app.frame();
    expect(frame).toContain("/login");
    expect(frame).toContain("/logout");
    expect(frame).not.toContain("Change color theme");
    // Selection resets to the first match after typing.
    expect(selectedRows(app)[0]).toStartWith("/login");
  });

  test("up arrow stops at the first item", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/"));
    await app.step(() => app.mockInput.pressArrow("up"));
    expect(selectedRows(app)[0]).toStartWith("/new");
  });

  test("escape closes the menu and keeps the text", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/the"));
    expect(app.frame()).toContain("Change color theme");
    await app.pressEscape();
    expect(app.frame()).not.toContain("Change color theme");
    expect(app.frame()).toContain("/the");
  });

  test("shows an empty state when nothing matches", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/zzz"));
    expect(app.frame()).toContain("No matching commands");
  });

  test("clicking a filtered command runs that command", async () => {
    // Regression: the click handler used to capture the unfiltered list.
    const app = await start();
    await app.step(() => app.mockInput.typeText("/th"));
    const { x, y } = app.locate("/theme");
    await app.step(() => app.mockMouse.click(x, y));
    expect(app.frame()).toContain("Select Theme");
  });

  test("a fully typed command runs even after the menu closed", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/theme "));
    expect(app.frame()).not.toContain("Change color theme");
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Select Theme");
    expect(app.prompts).toEqual([]);
  });

  test("/new on an empty conversation says so", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/new"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Already in a new conversation");
  });
});

describe("theme dialog", () => {
  async function openThemeDialog(themeName?: string) {
    const app = await start({
      height: 30,
      preferences: themeName ? { themeName } : {},
    });
    await app.step(() => app.mockInput.typeText("/theme"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Select Theme");
    return app;
  }

  test("starts on the saved theme", async () => {
    const app = await openThemeDialog("Monokai Pro");
    expect(selectedRows(app, "Monokai Pro")[0]).toContain("Monokai Pro");
  });

  test("up arrow moves the selection up", async () => {
    // Regression: Math.min(0, i - 1) sent the selection to -1.
    const app = await openThemeDialog("Monokai Pro");
    await app.step(() => app.mockInput.pressArrow("up"));
    expect(selectedRows(app, "Dracula")[0]).toContain("Dracula");
  });

  test("arrows preview themes and Enter saves the choice", async () => {
    const app = await openThemeDialog();
    await app.step(() => app.mockInput.pressArrow("down"));
    await app.step(() => app.mockInput.pressArrow("down"));
    // Previewing must not write preferences.
    expect(app.store.load()).toEqual({});
    expect(selectedRows(app, "Dracula")[0]).toContain("Dracula");

    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).not.toContain("Select Theme");
    expect(app.store.load()).toEqual({ themeName: "Dracula" });
  });

  test("escape restores the original theme", async () => {
    const app = await openThemeDialog();
    await app.step(() => app.mockInput.pressArrow("down"));
    await app.pressEscape();
    expect(app.frame()).not.toContain("Select Theme");
    expect(app.store.load()).toEqual({});
    // The prompt bar is painted with the original theme's surface again.
    expect(
      app.rowsWithBackground(THEMES[0]!.colors.surface).join(" "),
    ).toContain("Ask anything");
  });

  test("search filters themes and highlights the first match", async () => {
    const app = await openThemeDialog();
    await app.step(() => app.mockInput.typeText("gruv"));
    expect(app.frame()).toContain("Gruvbox Dark");
    expect(app.frame()).not.toContain("Nightfox");
    expect(selectedRows(app, "Gruvbox Dark")[0]).toContain("Gruvbox Dark");
  });
});

describe("ctrl+c", () => {
  test("clears the prompt, then needs two presses to exit", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("draft"));
    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.frame()).toContain("Ask anything");
    expect(app.exitCount).toBe(0);

    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.frame()).toContain("Press ctrl+c again to exit");
    expect(app.exitCount).toBe(0);

    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.exitCount).toBe(1);
  });

  test("closes an open dialog before anything else", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/theme"));
    await app.step(() => app.mockInput.pressEnter());
    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.frame()).not.toContain("Select Theme");
    expect(app.exitCount).toBe(0);
  });

  test("closes the command menu before clearing the prompt", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/mo"));
    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.frame()).not.toContain("Select AI model");
    expect(app.frame()).toContain("/mo");
    expect(app.exitCount).toBe(0);
  });
});

describe("short terminals", () => {
  test("the command menu never grows past the top of the screen", async () => {
    const app = await start({ height: 12 });
    await app.step(() => app.mockInput.typeText("/"));
    const frame = app.frame();
    expect(frame).toContain("/new");
    // The prompt is still fully visible below the menu.
    expect(frame).toContain("Build › opus-5-5");

    // Arrowing to the last command scrolls it into view.
    for (let i = 0; i < 9; i++) {
      await app.step(() => app.mockInput.pressArrow("down"));
    }
    expect(selectedRows(app)[0]).toStartWith("/exit");
  });

  test("the theme dialog shrinks its list to fit", async () => {
    const app = await start({ height: 13 });
    await app.step(() => app.mockInput.typeText("/theme"));
    await app.step(() => app.mockInput.pressEnter());
    const frame = app.frame();
    expect(frame).toContain("Select Theme");
    expect(frame).toContain("Nightfox");
    // 13 rows leave room for fewer than the usual 6 items.
    expect(frame).not.toContain("Nord");
  });
});

describe("theme dialog hover", () => {
  test("previews a hovered theme only after the pointer rests", async () => {
    const app = await start({ height: 30 });
    await app.step(() => app.mockInput.typeText("/theme"));
    await app.step(() => app.mockInput.pressEnter());

    const { x, y } = app.locate("Dracula");
    await app.step(() => app.mockMouse.moveTo(x, y));
    // Highlighted (Nightfox selection color) but not previewed yet.
    expect(selectedRows(app)[0]).toContain("Dracula");
    const dialogIn = (theme: string) =>
      app.rowsWithBackground(findTheme(theme)!.colors.dialogSurface).join(" ");
    expect(dialogIn("Nightfox")).toContain("Select Theme");

    await app.step(() => Bun.sleep(200));
    expect(dialogIn("Dracula")).toContain("Select Theme");
  });
});

describe("conversation", () => {
  test("a prompt switches to the transcript with a one-time notice", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("first question"));
    await app.step(() => app.mockInput.pressEnter());
    let frame = app.frame();
    expect(frame).toContain("first question");
    expect(frame).toContain("Build · opus-5-5");
    expect(frame).toContain("No agent is connected yet");
    expect(frame).toContain("/new start over");

    await app.step(() => app.mockInput.typeText("second question"));
    await app.step(() => app.mockInput.pressEnter());
    frame = app.frame();
    expect(frame).toContain("second question");
    expect(frame.split("No agent is connected yet")).toHaveLength(2);
  });

  test("/new clears the conversation", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.step(() => app.mockInput.typeText("/new"));
    await app.step(() => app.mockInput.pressEnter());
    const frame = app.frame();
    expect(frame).toContain("Started a new conversation");
    expect(frame).not.toContain("No agent is connected yet");
    expect(frame).toContain("Your AI coding agent");
  });
});

describe("agent mode and model", () => {
  test("tab switches between Build and Plan and remembers it", async () => {
    const app = await start();
    await app.step(() => app.mockInput.pressTab());
    expect(app.frame()).toContain("Plan › opus-5-5");
    expect(app.store.load().agentMode).toBe("plan");

    await app.step(() => app.mockInput.pressTab());
    expect(app.frame()).toContain("Build › opus-5-5");
  });

  test("starts in the saved mode with the saved model", async () => {
    const app = await start({
      preferences: { agentMode: "plan", modelId: "claude-haiku-5-5" },
    });
    expect(app.frame()).toContain("Plan › haiku-5-5");
  });

  test("/models picks a model", async () => {
    const app = await start({ height: 30 });
    await app.step(() => app.mockInput.typeText("/models"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Claude Opus 5.5");
    await app.step(() => app.mockInput.typeText("sonnet"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Build › sonnet-5-5");
    expect(app.frame()).toContain("Using Claude Sonnet 5.5");
    expect(app.store.load().modelId).toBe("claude-sonnet-5-5");
  });

  test("/agents picks a mode", async () => {
    const app = await start({ height: 30 });
    await app.step(() => app.mockInput.typeText("/agents"));
    await app.step(() => app.mockInput.pressEnter());
    await app.step(() => app.mockInput.pressArrow("down"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Plan › opus-5-5");
  });
});

describe("command menu extras", () => {
  test("tab completes the selected command", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/th"));
    await app.step(() => app.mockInput.pressTab());
    expect(app.frame()).toContain("/theme");
    // Still in the menu: tab must not switch the agent mode.
    expect(app.frame()).toContain("Build › opus-5-5");
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Select Theme");
  });

  test("finds commands by description", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/billing"));
    expect(selectedRows(app)[0]).toStartWith("/usage");
  });

  test("shows menu key hints while open", async () => {
    const app = await start();
    expect(app.frame()).toContain("tab switch mode");
    await app.step(() => app.mockInput.typeText("/"));
    expect(app.frame()).toContain("tab complete");
  });
});
