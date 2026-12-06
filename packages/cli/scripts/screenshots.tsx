/**
 * Renders the app in an in-memory terminal, drives it into a few states and
 * writes PNG screenshots to docs/screenshots (via headless Edge/Chrome).
 *
 *   bun run screenshots
 *
 * Set BROWSER_PATH to point at a Chromium-based browser if it is not found.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type CapturedFrame, type RGBA, TextAttributes } from "@opentui/core";
import { testRender } from "@opentui/react/test-utils";
import type { ReactNode } from "react";
import { Header } from "../src/components/header";
import {
  createMemoryPreferencesStore,
  type Preferences,
} from "../src/lib/preferences";
import { ThemeProvider } from "../src/providers/theme";
import { DEFAULT_THEME } from "../src/theme";
import { type FakeServerOptions, fakeSession } from "../test/fake-server";
import { renderApp } from "../test/helpers";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const COLS = 100;
const ROWS = 30;
const FONT_SIZE = 16;
const LINE_HEIGHT = 19; // matches Cascadia Mono's ascent+descent so block glyphs tile
const CELL_WIDTH = 9; // Cascadia Mono advance at 16px is ~8.8px; ch units keep it exact.
const DOCS_DIR = resolve(import.meta.dir, "../../../docs");
const OUT_DIR = join(DOCS_DIR, "screenshots");

type App = Awaited<ReturnType<typeof renderApp>>;
type Shot = {
  name: string;
  title: string;
  preferences?: Preferences;
  server?: FakeServerOptions;
  /** Use the demo project folder for @mentions. */
  demoProject?: boolean;
  /** Run in a folder with a real settings.tsx for the agent to edit. */
  editProject?: boolean;
  /** Terminal size (default COLS × ROWS). */
  cols?: number;
  rows?: number;
  /** Where the PNG goes, relative to docs/ (default screenshots/<name>.png). */
  out?: string;
  drive?: (app: App) => Promise<void>;
  /** Render this element alone instead of the whole app. */
  element?: ReactNode;
};

/** A small project tree for the @mention screenshot. */
function createDemoProject(dir: string): string {
  const root = join(dir, "demo-project");
  for (const folder of ["src/components", "src/routes", "test"]) {
    mkdirSync(join(root, folder), { recursive: true });
  }
  for (const file of [
    "src/app.tsx",
    "src/auth.ts",
    "src/settings.tsx",
    "package.json",
    "README.md",
  ]) {
    writeFileSync(join(root, file), "");
  }
  return root;
}

const SETTINGS_SOURCE = `export function Settings() {
  const [theme] = useTheme();
  return <Page title="Settings" />;
}
`;

function createEditProject(dir: string): string {
  const root = join(dir, "edit-project");
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src", "settings.tsx"), SETTINGS_SOURCE);
  return root;
}

const APPROVAL_SERVER: FakeServerOptions = {
  toolCall: {
    toolName: "editFile",
    input: {
      path: "src/settings.tsx",
      oldString: "  const [theme] = useTheme();\n",
      newString:
        '  const [theme, setTheme] = useTheme();\n  const dark = theme === "dark";\n',
    },
  },
};

async function driveApproval(app: App) {
  await app.step(() =>
    app.mockInput.typeText("Add a dark mode toggle to the settings page"),
  );
  await app.step(() => app.mockInput.pressEnter());
  await app.waitForText("Make this edit to src/settings.tsx?");
  await app.step(() => Bun.sleep(2000)); // Syntax highlighting is async.
}

const SHOTS: Shot[] = [
  {
    name: "01-home",
    title: "Home screen",
    drive: async () => {},
  },
  {
    name: "02-command-menu",
    title: "Slash-command menu",
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/"));
      await app.step(() => app.mockInput.pressArrow("down"));
      await app.step(() => app.mockInput.pressArrow("down"));
    },
  },
  {
    name: "03-command-filter",
    title: "Command matches with highlighting",
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/ag"));
    },
  },
  {
    name: "04-conversation",
    title: "Conversation in Build and Plan mode",
    server: {
      reasoning:
        "The settings page already reads the theme from context, so the toggle only needs to write it.",
      reply:
        "Added a Dark mode switch to src/settings.tsx. It saves the choice to localStorage and applies it on load, so the page no longer flashes light first.",
    },
    drive: async (app) => {
      await app.step(() =>
        app.mockInput.typeText("Add a dark mode toggle to the settings page"),
      );
      await app.step(() => app.mockInput.pressEnter());
      await app.waitForText("Build › opus-5-5 › 1.2s");
      await app.step(() => app.mockInput.pressTab());
      await app.step(() => app.mockInput.typeText("Now plan the tests for it"));
    },
  },
  {
    name: "05-model-picker",
    title: "Model picker",
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/models"));
      await app.step(() => app.mockInput.pressEnter());
      await app.step(() => app.mockInput.pressArrow("down"));
    },
  },
  {
    name: "06-theme-dialog",
    title: "Theme picker with swatches and live preview",
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/theme"));
      await app.step(() => app.mockInput.pressEnter());
      for (let i = 0; i < 4; i++) {
        await app.step(() => app.mockInput.pressArrow("down"));
      }
    },
  },
  {
    name: "07-theme-search",
    title: "Searching themes",
    preferences: { themeName: "Rosé Pine" },
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/theme"));
      await app.step(() => app.mockInput.pressEnter());
      await app.step(() => app.mockInput.typeText("dark"));
      await app.step(() => app.mockInput.pressArrow("down"));
    },
  },
  {
    name: "08-toast",
    title: "Toast after switching model (Plan mode, Dracula)",
    preferences: { themeName: "Dracula", agentMode: "plan" },
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/models"));
      await app.step(() => app.mockInput.pressEnter());
      await app.step(() => app.mockInput.typeText("sonnet"));
      await app.step(() => app.mockInput.pressEnter());
    },
  },
  {
    name: "09-exit-confirm",
    title: "Ctrl+C asks before quitting (Gruvbox Dark)",
    preferences: { themeName: "Gruvbox Dark" },
    drive: async (app) => {
      await app.step(() => app.mockInput.pressCtrlC());
    },
  },
  {
    name: "10-file-mentions",
    title: "Mentioning files with @",
    preferences: { themeName: "Tokyo Night" },
    demoProject: true,
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("Explain @src/"));
      await app.waitForText("settings.tsx");
      await app.step(() => app.mockInput.pressArrow("down"));
    },
  },
  {
    name: "11-sessions",
    title: "Reopening a past session",
    preferences: { themeName: "Catppuccin Mocha" },
    server: {
      sessions: [
        fakeSession("s3", "Add a dark mode toggle to the settings page"),
        fakeSession("s2", "Why does the login redirect loop?"),
        fakeSession("s1", "Migrate the database to Postgres"),
      ],
    },
    drive: async (app) => {
      await app.step(() => app.mockInput.typeText("/sessions"));
      await app.step(() => app.mockInput.pressEnter());
      await app.waitForText("redirect loop");
      await app.step(() => app.mockInput.pressArrow("down"));
    },
  },
  {
    name: "12-approval",
    title: "Approving an edit, with its diff",
    editProject: true,
    drive: driveApproval,
    server: APPROVAL_SERVER,
  },
  {
    name: "13-markdown",
    title: "Markdown replies, effort and usage in the status bar",
    preferences: { themeName: "Tokyo Night" },
    server: {
      contextTokens: 48_200,
      credits: 12,
      reply: [
        "## Why the login loops",
        "",
        "The **session cookie** is set on `/api` only, so the app never sees it:",
        "",
        "```ts",
        'res.cookie("session", token, { path: "/" });',
        "```",
        "",
        "- Set the cookie path to `/`",
        "- Clear old cookies once on deploy",
      ].join("\n"),
    },
    drive: async (app) => {
      await app.step(() =>
        app.mockInput.typeText("Why does the login redirect loop?"),
      );
      await app.step(() => app.mockInput.pressEnter());
      await app.waitForText("12 credits");
      await app.step(() => Bun.sleep(2000)); // Syntax highlighting is async.
    },
  },
  {
    name: "social-logo",
    title: "Logo in the GitHub social preview",
    cols: 38,
    rows: 6,
    out: "social/logo.png",
    element: (
      <ThemeProvider preferences={createMemoryPreferencesStore({})}>
        <box
          width="100%"
          height="100%"
          justifyContent="center"
          backgroundColor={DEFAULT_THEME.colors.background}
        >
          <Header />
        </box>
      </ThemeProvider>
    ),
  },
  {
    name: "social-app",
    title: "App in the GitHub social preview",
    editProject: true,
    cols: 74,
    rows: 27,
    out: "social/app.png",
    server: APPROVAL_SERVER,
    drive: driveApproval,
  },
];

function css(color: RGBA, opacity = 1): string {
  const [r, g, b, a] = color.toInts();
  return `rgba(${r},${g},${b},${((a / 255) * opacity).toFixed(3)})`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function frameToHtml(frame: CapturedFrame): string {
  const rows = frame.lines
    .map((line) => {
      const spans = line.spans
        .map((span) => {
          const dim = span.attributes & TextAttributes.DIM;
          const style = [
            // Terminals dim the glyph only, never the cell background.
            `color:${css(span.fg, dim ? 0.6 : 1)}`,
            `background:${css(span.bg)}`,
            `width:${span.width}ch`,
          ];
          if (span.attributes & TextAttributes.BOLD)
            style.push("font-weight:700");
          if (span.attributes & TextAttributes.ITALIC)
            style.push("font-style:italic");
          if (span.attributes & TextAttributes.UNDERLINE)
            style.push("text-decoration:underline");
          return `<span style="${style.join(";")}">${escapeHtml(span.text)}</span>`;
        })
        .join("");
      return `<div class="row">${spans}</div>`;
    })
    // No whitespace between rows: .term uses white-space:pre.
    .join("");

  // Paint any spare window area with the terminal's own background.
  const corner = frame.lines[0]?.spans[0]?.bg;
  const edge = corner ? css(corner) : "#000";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:${edge}}
.term{font-family:"Cascadia Mono","Consolas",monospace;font-size:${FONT_SIZE}px;
  line-height:${LINE_HEIGHT}px;width:${frame.cols}ch;white-space:pre;font-variant-ligatures:none}
.row{height:${LINE_HEIGHT}px;display:flex;overflow:hidden}
.row span{display:inline-block;overflow:hidden;flex:none}
</style></head><body><div class="term">${rows}</div></body></html>`;
}

function findBrowser(): string | undefined {
  const candidates = [
    process.env.BROWSER_PATH,
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return candidates.find((path): path is string => !!path && existsSync(path));
}

async function screenshot(
  browser: string,
  html: string,
  out: string,
  profileDir: string,
  cols: number,
  rows: number,
) {
  const width = Math.ceil(cols * CELL_WIDTH) + 40;
  const height = rows * LINE_HEIGHT;
  const proc = Bun.spawn(
    [
      browser,
      "--headless",
      "--disable-gpu",
      "--hide-scrollbars",
      "--force-device-scale-factor=2",
      `--user-data-dir=${profileDir}`,
      `--window-size=${width},${height}`,
      `--screenshot=${out}`,
      `file:///${html.replace(/\\/g, "/")}`,
    ],
    { stdout: "ignore", stderr: "ignore" },
  );
  await proc.exited;
  if (!existsSync(out)) {
    throw new Error(`Browser did not write ${out}`);
  }
}

const browser = findBrowser();
const workDir = mkdtempSync(join(tmpdir(), "nightcode-shots-"));
mkdirSync(OUT_DIR, { recursive: true });

try {
  const startCwd = process.cwd();
  for (const shot of SHOTS) {
    // The agent's tools work in process.cwd().
    const editRoot = shot.editProject ? createEditProject(workDir) : undefined;
    process.chdir(editRoot ?? startCwd);
    let frame: CapturedFrame;
    if (shot.element) {
      const setup = await testRender(shot.element, {
        width: shot.cols ?? COLS,
        height: shot.rows ?? ROWS,
      });
      await setup.renderOnce();
      frame = setup.captureSpans();
      setup.renderer.destroy();
    } else {
      const app = await renderApp({
        width: shot.cols ?? COLS,
        height: shot.rows ?? ROWS,
        preferences: shot.preferences,
        server: shot.server,
        root: shot.demoProject ? createDemoProject(workDir) : editRoot,
      });
      await shot.drive?.(app);
      frame = app.captureSpans();
      await app.dispose();
    }
    const html = frameToHtml(frame);

    const htmlPath = join(workDir, `${shot.name}.html`);
    writeFileSync(htmlPath, html);

    if (browser) {
      const out = shot.out
        ? join(DOCS_DIR, shot.out)
        : join(OUT_DIR, `${shot.name}.png`);
      await screenshot(
        browser,
        htmlPath,
        out,
        join(workDir, "profile"),
        shot.cols ?? COLS,
        shot.rows ?? ROWS,
      );
      console.log(`✓ ${shot.title} → ${out}`);
    } else {
      const out = join(OUT_DIR, `${shot.name}.html`);
      writeFileSync(out, html);
      console.log(`✓ ${shot.title} → ${out} (no browser found for PNG)`);
    }
  }
} finally {
  process.chdir(import.meta.dir);
  rmSync(workDir, { recursive: true, force: true });
}
