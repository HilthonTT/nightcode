# nightcode

A terminal-based AI coding agent, built with [OpenTUI](https://github.com/sst/opentui) and React on Bun.

Following the tutorial of CodeWithAntonio
https://www.youtube.com/watch?v=k_D_C3ExypU

![Home screen](docs/screenshots/01-home.png)

| Slash-command menu                                            | Theme picker (live preview)                               |
| ------------------------------------------------------------- | --------------------------------------------------------- |
| ![Command menu](docs/screenshots/02-command-menu.png)         | ![Theme dialog](docs/screenshots/04-theme-dialog.png)     |
| ![Filtering commands](docs/screenshots/03-command-filter.png) | ![Searching themes](docs/screenshots/05-theme-search.png) |
| ![Toast](docs/screenshots/06-toast.png)                       | ![Prompt](docs/screenshots/07-prompt.png)                 |

## Getting started

```sh
bun install
bun run dev:cli      # run with file watching
bun run start:cli    # run once
```

| Script                | What it does                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `bun run test`        | Unit tests and full-app tests in an in-memory terminal                                     |
| `bun run typecheck`   | `tsc --noEmit` for the CLI package                                                         |
| `bun run lint`        | Biome lint + format check (`bun run format` applies fixes)                                 |
| `bun run check`       | Lint, typecheck and test in one go                                                         |
| `bun run screenshots` | Re-renders `docs/screenshots/*.png` (needs Edge or Chrome; set `BROWSER_PATH` to override) |

## Keys

| Key             | Action                                                               |
| --------------- | -------------------------------------------------------------------- |
| `/`             | Open the command menu; keep typing to filter                         |
| `↑` `↓` / mouse | Move the selection in menus and dialogs                              |
| `Enter`         | Run the selected command, pick the selected item, or send the prompt |
| `Shift+Enter`   | New line in the prompt                                               |
| `Esc`           | Close the menu or dialog                                             |
| `Ctrl+C`        | Close the top-most layer, then clear the prompt, then quit           |

The selected theme is saved to `~/.nightcode/preferences.json`.

## Architecture (`packages/cli`)

```
src/
  index.tsx              Entry point: creates the renderer and mounts <App>
  app.tsx                <App> (providers) and the screen layout
  commands/              Slash commands
    registry.tsx           The command list: add new commands here
    filter.ts              Pure matching helpers (menu query, prefix filter, exact match)
    use-command-runner.ts  Runs a command with { exit, toast, dialog }
  components/
    input-bar/             Prompt, command menu and its state hook
    dialogs/               Dialog contents (theme picker)
    dialog-search-list.tsx Reusable filterable pick list for dialogs
    ui/borders.ts          Border character sets
    error-boundary.tsx     Crash screen for render errors
  hooks/
    use-list-selection.ts  Shared ↑/↓ selection + scroll-into-view for lists
  lib/
    preferences.ts         File-backed (and in-memory) preferences store
    list-navigation.ts     Pure index helpers
  providers/             App-wide React context
    keyboard-layer.tsx     Layer stack, the single key listener, Ctrl+C routing
    theme.tsx              Current theme, persistent set + session-only preview
    dialog.tsx, toast.tsx  Overlays
  theme/                 Theme types and the palette list (defineTheme)
test/
  app.test.tsx           Drives the real app with simulated keys and mouse
  unit.test.ts           Commands, themes, preferences, helpers
  resilience.test.tsx    Error boundary and failing commands
scripts/screenshots.tsx  Renders app states to PNG
```

**Keyboard layers.** The prompt (`base`), command menu (`command`) and dialogs (`dialog`) are layers on a stack. `KeyboardLayerProvider` owns the app's only key listener and hands each key to the handlers of the top layer alone, so two layers can never act on the same key. Register a handler with `useLayerKeys(Layer.Dialog, (key) => …)` and return `true` when the key was used. `Ctrl+C` walks down the stack until a layer handles it, and quits if none does.

**Errors.** Render errors show a crash screen (`ErrorBoundary`). A command that throws or rejects shows an error toast. Uncaught exceptions and unhandled rejections restore the terminal before the process exits and print the error.

**Adding a command.** Append an entry to `src/commands/registry.tsx`. An `action` receives `{ exit, toast, dialog }`; a command without an action is inserted into the prompt as `/name ` so the user can type arguments.

**Adding a theme.** Add a `defineTheme("Name", { ... })` entry to `src/theme/themes.ts`. Text colors (`text`, `textMuted`, `selectionText`) have shared defaults and can be overridden per theme. The unit tests check that names are unique and colors are valid hex.
