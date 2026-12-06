import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_AGENT_STEPS } from "../src/hooks/use-chat";
import { findTheme, THEMES } from "../src/theme";
import { fakeSession } from "./fake-server";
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
    for (let i = 0; i < 12; i++) {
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
  test("a prompt creates a session and streams the reply", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("Fix the login bug"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");

    const frame = app.frame();
    expect(frame).toContain("Fix the login bug");
    expect(frame).toContain("Build › opus-5-5 › 1.2s");
    expect(frame).toContain("/new start over");
    expect(app.prompts).toEqual(["Fix the login bug"]);

    const [create, chat] = app.server.requests;
    expect(create).toMatchObject({
      method: "POST",
      path: "/sessions",
      body: { title: "Fix the login bug" },
    });
    expect(chat).toMatchObject({
      method: "POST",
      path: "/chat",
      body: { mode: "BUILD", model: "claude-opus-5-5" },
    });
  });

  test("follow-up prompts use the current mode and model", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("first"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");

    await app.step(() => app.mockInput.pressTab());
    await app.step(() => app.mockInput.typeText("second"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(
      () => app.server.requests.filter((r) => r.path === "/chat").length === 2,
      "second chat request",
    );
    const lastChat = app.server.requests.at(-1)!;
    expect(lastChat.body).toMatchObject({ mode: "PLAN" });
    await app.waitForText("Plan › opus-5-5 › 1.2s");
  });

  test("shows a spinner while the reply streams, and esc stops it", async () => {
    const app = await start({ server: { holdReplies: true } });
    await app.step(() => app.mockInput.typeText("long task"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("esc interrupt");
    await app.pressEscape();
    await app.waitFor(
      () => !app.frame().includes("esc interrupt"),
      "the reply to stop",
    );
    expect(app.frame()).toContain("enter send");
  });

  test("a failed session goes back home with an error", async () => {
    const app = await start({
      server: { createError: "Database unavailable" },
    });
    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Database unavailable");
    expect(app.frame()).toContain("Your AI coding agent");
  });

  test("/new goes back to the home screen", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/new"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Already in a new conversation");

    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");
    await app.step(() => app.mockInput.typeText("/new"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Your AI coding agent");
    expect(app.frame()).not.toContain("Hello from the agent");
  });
});

describe("agent loop", () => {
  type ChatBody = {
    messages: { role: string; parts: { type: string; state?: string }[] }[];
  };
  const chatRequests = (app: App) =>
    app.server.requests.filter((r) => r.path === "/chat");
  const toolStates = (body: unknown) =>
    (body as ChatBody).messages.flatMap((m) =>
      m.parts.filter((p) => p.type.startsWith("tool-")).map((p) => p.state),
    );

  test("runs the agent's tool and sends the result back", async () => {
    const app = await start({
      server: { toolCall: { toolName: "listDirectory", input: { path: "." } } },
    });
    await app.step(() => app.mockInput.typeText("what is here?"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");

    const [first, second] = chatRequests(app);
    expect(chatRequests(app)).toHaveLength(2);
    expect(toolStates(first!.body)).toEqual([]);
    expect(toolStates(second!.body)).toEqual(["output-available"]);
  });

  test(`pauses after ${MAX_AGENT_STEPS} steps until the next prompt`, async () => {
    const app = await start({
      server: {
        toolCall: { toolName: "listDirectory", input: { path: "." } },
        toolSteps: 1000,
      },
    });
    await app.step(() => app.mockInput.typeText("loop forever"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText(`Paused after ${MAX_AGENT_STEPS} steps`, 15_000);
    expect(chatRequests(app)).toHaveLength(MAX_AGENT_STEPS);

    // The next prompt carries the tool results the server has not seen.
    await app.step(() => app.mockInput.typeText("keep going"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).not.toContain("Paused after");
    await app.waitFor(
      () => chatRequests(app).length > MAX_AGENT_STEPS,
      "the next request",
    );
    const resumed = chatRequests(app)[MAX_AGENT_STEPS]!.body as ChatBody;
    expect(resumed.messages.map((m) => m.role)).toEqual(["assistant", "user"]);
    expect(toolStates(resumed).at(-1)).toBe("output-available");
  });

  test("esc stops a running tool and nothing more is sent", async () => {
    const app = await start({
      server: { toolCall: { toolName: "bash", input: { command: "sleep 5" } } },
      allow: ["bash(sleep 5)"],
    });
    await app.step(() => app.mockInput.typeText("run it"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(
      () =>
        chatRequests(app).length === 1 && app.frame().includes("esc interrupt"),
      "the tool to start",
    );

    // Busy while the tool runs: a new prompt waits in the input.
    await app.step(() => app.mockInput.typeText("try again"));
    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("Wait for the reply");
    expect(app.frame()).toContain("try again");

    await app.pressEscape();
    await app.waitForText("Interrupted by the user");
    await app.step(() => Bun.sleep(100));
    expect(chatRequests(app)).toHaveLength(1);

    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(() => chatRequests(app).length >= 2, "the next request");
    expect(toolStates(chatRequests(app)[1]!.body)).toEqual(["output-error"]);
  });
});

describe("sessions", () => {
  const pastSession = fakeSession("past-1", "Refactor auth", [
    {
      id: "u1",
      role: "user",
      parts: [{ type: "text", text: "Refactor the auth module" }],
      metadata: { mode: "PLAN", model: "claude-sonnet-5-5" },
    },
    {
      id: "a1",
      role: "assistant",
      parts: [{ type: "text", text: "Here is the plan" }],
      metadata: { mode: "PLAN", model: "claude-sonnet-5-5", durationMs: 4000 },
    },
  ]);

  test("/sessions lists past sessions and opens one", async () => {
    const app = await start({ server: { sessions: [pastSession] } });
    await app.step(() => app.mockInput.typeText("/sessions"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Refactor auth");
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Here is the plan");
    expect(app.frame()).toContain("Refactor the auth module");
    expect(app.frame()).toContain("Plan › sonnet-5-5 › 4s");
  });

  test("an unknown session goes home with an error", async () => {
    const app = await start({ route: "/sessions/missing" });
    await app.waitForText("Session not found");
    expect(app.frame()).toContain("Your AI coding agent");
  });
});

describe("file mentions", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "nightcode-mentions-"));
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "app.tsx"), "");
    writeFileSync(join(root, "README.md"), "");
  });

  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test("@ lists files and Enter inserts the selected path", async () => {
    const app = await start({ root });
    await app.step(() => app.mockInput.typeText("look at @READ"));
    await app.waitForText("README.md");
    expect(app.frame()).toContain("enter insert");

    await app.step(() => app.mockInput.pressEnter());
    expect(app.frame()).toContain("look at @README.md");
    expect(app.prompts).toEqual([]);
  });

  test("folders keep the menu open for the next segment", async () => {
    const app = await start({ root });
    await app.step(() => app.mockInput.typeText("@sr"));
    await app.waitForText("folder");
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("src/app.tsx");
  });

  test("escape closes the menu and keeps the text", async () => {
    const app = await start({ root });
    await app.step(() => app.mockInput.typeText("@READ"));
    await app.waitForText("README.md");
    await app.pressEscape();
    expect(app.frame()).not.toContain("enter insert");
    expect(app.frame()).toContain("@READ");
  });
});

describe("agent mode and model", () => {
  test("tab switches between Build and Plan and remembers it", async () => {
    const app = await start();
    await app.step(() => app.mockInput.pressTab());
    expect(app.frame()).toContain("Plan › opus-5-5");
    expect(app.store.load().agentMode).toBe("PLAN");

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

describe("approvals, diffs and undo", () => {
  type ChatBody = {
    messages: { role: string; parts: { type: string; state?: string }[] }[];
  };
  const chatRequests = (app: App) =>
    app.server.requests.filter((r) => r.path === "/chat");
  const toolStates = (body: unknown) =>
    (body as ChatBody).messages.flatMap((m) =>
      m.parts.filter((p) => p.type.startsWith("tool-")).map((p) => p.state),
    );
  const edit = {
    toolName: "editFile",
    input: { path: "src/app.ts", oldString: "a = 1", newString: "a = 2" },
  };

  let dir: string;
  let previousCwd: string;
  const appFile = () => Bun.file(join(dir, "src", "app.ts")).text();

  // The agent's tools work in process.cwd().
  beforeEach(() => {
    previousCwd = process.cwd();
    dir = mkdtempSync(join(tmpdir(), "nightcode-edits-"));
    mkdirSync(join(dir, "src"));
    writeFileSync(join(dir, "src", "app.ts"), "const a = 1;\n");
    process.chdir(dir);
  });
  afterEach(() => {
    process.chdir(previousCwd);
    rmSync(dir, { recursive: true, force: true });
  });

  test("an edit waits for approval with a diff, then /undo restores it", async () => {
    const app = await start({ root: dir, server: { toolCall: edit } });
    await app.step(() => app.mockInput.typeText("bump a"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Make this edit to src/app.ts?");
    expect(app.frame()).toContain("const a = 2;");
    expect(await appFile()).toBe("const a = 1;\n");

    await app.step(() => app.mockInput.typeText("1"));
    await app.waitForText("Hello from the agent");
    expect(await appFile()).toBe("const a = 2;\n");
    // The transcript keeps the diff of the edit.
    expect(app.frame()).toContain("Edit file src/app.ts");
    expect(app.frame()).toContain("const a = 2;");

    await app.step(() => app.mockInput.typeText("/undo"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Restored 1 file");
    expect(await appFile()).toBe("const a = 1;\n");

    // The model hears about the undo with the next prompt (not shown).
    await app.step(() => app.mockInput.typeText("ok"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(() => chatRequests(app).length >= 3, "the next prompt");
    expect(JSON.stringify(chatRequests(app)[2]!.body)).toContain(
      "undid your file changes",
    );
    expect(app.frame()).not.toContain("nightcode-note");
  });

  test("denying stops the agent and tells it why", async () => {
    const app = await start({ root: dir, server: { toolCall: edit } });
    await app.step(() => app.mockInput.typeText("bump a"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Make this edit");
    await app.pressEscape();
    await app.waitForText("The user denied this tool call");
    await app.step(() => Bun.sleep(100));
    expect(chatRequests(app)).toHaveLength(1);
    expect(await appFile()).toBe("const a = 1;\n");

    await app.step(() => app.mockInput.typeText("do it differently"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(() => chatRequests(app).length >= 2, "the next prompt");
    expect(toolStates(chatRequests(app)[1]!.body)).toEqual(["output-error"]);
  });

  test("'always' saves a bash rule for the project", async () => {
    const app = await start({
      root: dir,
      server: { toolCall: { toolName: "bash", input: { command: "echo hi" } } },
    });
    await app.step(() => app.mockInput.typeText("say hi"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Run this command?");
    expect(app.frame()).toContain("$ echo hi");
    await app.step(() => app.mockInput.typeText("2"));
    await app.waitForText("Hello from the agent");
    expect(app.projectSettings.rules().allow).toEqual(["bash(echo hi)"]);
  });

  test("allowed commands run without asking", async () => {
    const app = await start({
      root: dir,
      server: { toolCall: { toolName: "bash", input: { command: "echo hi" } } },
      allow: ["bash(echo:*)"],
    });
    await app.step(() => app.mockInput.typeText("say hi"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");
    expect(app.frame()).not.toContain("Run this command?");
  });
});

describe("conversation extras", () => {
  test("replies render as markdown", async () => {
    const app = await start({
      server: { reply: "# Plan\n\nUse **bold** and `code` here." },
    });
    await app.step(() => app.mockInput.typeText("plan it"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Use bold and code here.");
    expect(app.frame()).not.toContain("**");
  });

  test("the status bar shows effort, context use and credits", async () => {
    const app = await start({
      server: { contextTokens: 120_000, credits: 7 },
    });
    expect(app.frame()).toContain("opus-5-5 · high");
    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("120K · 12% context · 7 credits");
  });

  test("/effort changes the effort and remembers it", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("/effort"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Select Effort");
    await app.step(() => app.mockInput.typeText("max"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("opus-5-5 · max");
    expect(app.store.load().effort).toBe("max");
  });

  test("↑ and ↓ walk through earlier prompts and back to the draft", async () => {
    const app = await start({ history: ["first prompt", "second prompt"] });
    await app.step(() => app.mockInput.typeText("draft"));
    await app.step(() => app.mockInput.pressArrow("up"));
    expect(app.frame()).toContain("second prompt");
    await app.step(() => app.mockInput.pressArrow("up"));
    expect(app.frame()).toContain("first prompt");
    await app.step(() => app.mockInput.pressArrow("down"));
    await app.step(() => app.mockInput.pressArrow("down"));
    expect(app.frame()).toContain("draft");
    expect(app.frame()).not.toContain("second prompt");

    await app.step(() => app.mockInput.pressEnter());
    expect(app.history.load().at(-1)).toBe("draft");
  });

  test("/compact replaces the conversation with a summary", async () => {
    const app = await start();
    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Hello from the agent");
    await app.step(() => app.mockInput.typeText("/compact"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("Conversation compacted");
    expect(app.frame()).toContain("The user asked for things.");
    expect(app.frame()).not.toContain("Hello from the agent");
  });

  test("a nearly full context is compacted before the next prompt", async () => {
    const app = await start({ server: { contextTokens: 900_000 } });
    await app.step(() => app.mockInput.typeText("hello"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitForText("90% context");
    await app.step(() => app.mockInput.typeText("more"));
    await app.step(() => app.mockInput.pressEnter());
    await app.waitFor(
      () => app.server.requests.filter((r) => r.path === "/chat").length >= 2,
      "the next prompt",
    );
    const paths = app.server.requests.map((r) => r.path);
    expect(paths.indexOf("/chat/compact")).toBeGreaterThan(-1);
    expect(paths.lastIndexOf("/chat")).toBeGreaterThan(
      paths.indexOf("/chat/compact"),
    );
  });
});
