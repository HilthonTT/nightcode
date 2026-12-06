# nightcode

A terminal-based AI coding agent, built with [OpenTUI](https://github.com/sst/opentui) and React on Bun.

Following the tutorial of CodeWithAntonio
https://www.youtube.com/watch?v=k_D_C3ExypU

![Home screen](docs/screenshots/01-home.png)

| Conversation (Build and Plan mode)                    | Slash-command menu                                         |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| ![Conversation](docs/screenshots/04-conversation.png) | ![Command menu](docs/screenshots/02-command-menu.png)      |
| ![Model picker](docs/screenshots/05-model-picker.png) | ![Command matches](docs/screenshots/03-command-filter.png) |
| ![Theme picker](docs/screenshots/06-theme-dialog.png) | ![Searching themes](docs/screenshots/07-theme-search.png)  |
| ![Toast](docs/screenshots/08-toast.png)               | ![Exit confirmation](docs/screenshots/09-exit-confirm.png) |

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

## Using it

Type a prompt and press Enter: the screen switches from the home view to a
conversation, with the prompt docked at the bottom. No agent backend is
connected yet, so prompts are recorded but not answered.

| Key             | Action                                                                                  |
| --------------- | --------------------------------------------------------------------------------------- |
| `/`             | Open the command menu; type to filter by name or description                            |
| `Tab`           | Switch between **Build** and **Plan** mode; in the command menu, complete the command   |
| `↑` `↓` / mouse | Move the selection in menus and pickers                                                 |
| `Enter`         | Send the prompt, run the selected command, or pick the selected item                    |
| `Shift+Enter`   | New line in the prompt                                                                  |
| `Esc`           | Close the menu or dialog                                                                |
| `Ctrl+C`        | Close the top-most layer, then clear the prompt; on an empty prompt press twice to quit |

| Command   | What it does                                                     |
| --------- | ---------------------------------------------------------------- |
| `/new`    | Clear the conversation                                           |
| `/agents` | Pick Build (edits files, runs commands) or Plan (read-only) mode |
| `/models` | Pick Claude Opus 5.5 (default), Sonnet 5.5 or Haiku 5.5          |
| `/theme`  | Pick one of 32 color themes with live preview                    |
| `/exit`   | Quit                                                             |

Theme, mode and model are saved to `~/.nightcode/preferences.json`. Modes
and models are defined in `src/config/agents.ts` and `src/config/models.ts`.

## Architecture (`packages/cli`)

```
src/
  index.tsx              Entry point: creates the renderer and mounts <App>
  app.tsx                <App> (providers) and the screen layout
  config/                Agent modes and models (edit to add more)
  commands/              Slash commands
    registry.tsx           The command list: add new commands here
    filter.ts              Pure matching helpers (menu query, prefix filter, exact match)
    use-command-runner.ts  Runs a command with { exit, toast, dialog, session }
  components/
    input-bar/             Prompt, command menu and its state hook
    dialogs/               Pickers: theme, agent, model (OptionDialog is the shared base)
    transcript.tsx         Conversation view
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
    session.tsx            Conversation messages, agent mode and model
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

**Adding a command.** Append an entry to `src/commands/registry.tsx`. An `action` receives `{ exit, toast, dialog, session }`; a command without an action is inserted into the prompt as `/name ` so the user can type arguments.

**Adding a theme.** Add a `defineTheme("Name", { ... })` entry to `src/theme/themes.ts`. Text colors (`text`, `textMuted`, `selectionText`) have shared defaults and can be overridden per theme. The unit tests check that names are unique and colors are valid hex.
