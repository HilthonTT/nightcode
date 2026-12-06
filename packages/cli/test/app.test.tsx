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
    expect(frame).toContain("Build › opus-4-6");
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
    expect(frame).not.toContain("/theme");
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

  test("toast commands show a toast", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/new"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Starting new conversation...");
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
  test("clears the prompt, then exits", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("draft"));
    await app.step(() => app.mockInput.pressCtrlC());
    expect(app.frame()).toContain("Ask anything");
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
    expect(frame).toContain("Build › opus-4-6");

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
