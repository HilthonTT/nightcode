# nightcode

A terminal-based AI coding agent: a TUI chat interface built with [OpenTUI](https://github.com/sst/opentui) and React, backed by an HTTP API that streams model replies and lets the agent read, search and edit your project. It asks before it changes a file or runs a command, shows every edit as a diff, and `/undo` puts the files back.

> Built while following the [CodeWithAntonio tutorial](https://www.youtube.com/watch?v=k_D_C3ExypU).

![Home screen](docs/screenshots/01-home.png)

| Approving an edit                                       | Markdown replies, effort and usage                         |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| ![Approval prompt](docs/screenshots/12-approval.png)    | ![Markdown reply](docs/screenshots/13-markdown.png)        |
| ![Conversation](docs/screenshots/04-conversation.png)   | ![Command menu](docs/screenshots/02-command-menu.png)      |
| ![File mentions](docs/screenshots/10-file-mentions.png) | ![Past sessions](docs/screenshots/11-sessions.png)         |
| ![Model picker](docs/screenshots/05-model-picker.png)   | ![Command matches](docs/screenshots/03-command-filter.png) |
| ![Theme picker](docs/screenshots/06-theme-dialog.png)   | ![Searching themes](docs/screenshots/07-theme-search.png)  |
| ![Toast](docs/screenshots/08-toast.png)                 | ![Exit confirmation](docs/screenshots/09-exit-confirm.png) |

## Packages

nightcode is a [Bun](https://bun.sh) workspace with four packages:

| Package                                    | Description                                                                                                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@nightcode/cli`](packages/cli)           | The terminal UI: OpenTUI + React, routed with an in-memory `react-router`. Chat, slash commands, `@` file mentions, dialogs, toasts and 32 color themes. Runs the agent's tools locally. |
| [`@nightcode/server`](packages/server)     | A [Hono](https://hono.dev) API. Streams model output with the [AI SDK](https://ai-sdk.dev), stores sessions, handles sign-in (Clerk) and credits (Polar), and reports errors to Sentry.  |
| [`@nightcode/shared`](packages/shared)     | [Zod](https://zod.dev) schemas, tool contracts and the model catalog, shared by both sides through a type-safe Hono RPC client.                                                          |
| [`@nightcode/database`](packages/database) | [Prisma](https://prisma.io) schema and client for Postgres.                                                                                                                              |

## Getting started

Requirements: Bun 1.3 or later, a Postgres database, and an Anthropic and/or OpenAI API key.

```sh
bun install
```

Copy `.env.example` to `.env` at the repo root and fill it in. `bun install` generates the Prisma client, which needs `DATABASE_URL` to be set. Then create the tables:

```sh
bun run --cwd packages/database db:migrate
```

A database created earlier with `prisma db push` already has the tables; mark the first migration as applied once instead: `bunx --cwd packages/database prisma migrate resolve --applied 0001_init`.

Run the API and the terminal UI in separate terminals:

```sh
bun run dev:server   # http://localhost:3000
bun run dev:cli
```

### Configuration

All variables are read from `.env` at the repo root (see [`.env.example`](.env.example)). The server checks them on start and lists everything missing at once.

| Variable                                              | Needed for                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`                                        | Postgres connection string (required)                                         |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`                 | The `claude-*` / `gpt-*` models (at least one)                                |
| `CLERK_*`, `JWT_SECRET`                               | `/login` (OAuth with PKCE through Clerk)                                      |
| `POLAR_*`                                             | Credits: `/upgrade` and `/usage`; `POLAR_SERVER` is `sandbox` or `production` |
| `API_URL`                                             | Where the CLI finds the server (default `http://localhost:3000`)              |
| `PORT`, `NODE_ENV`                                    | Server port (default 3000); `production` logs JSON lines                      |
| `SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE`             | Error reporting (off when unset; no request bodies or tokens are sent)        |
| `RATE_LIMIT_CHAT_PER_MINUTE`, `RATE_LIMIT_PER_MINUTE` | Requests per user per minute to `/chat` and to the rest (60 / 300)            |
| `MAX_STEP_DURATION_MS`, `SHUTDOWN_TIMEOUT_MS`         | Longest model call (10 min) and graceful-shutdown wait (30 s)                 |

### Scripts

| Script                           | What it does                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `bun run dev:cli` / `dev:server` | Run the UI / API with file watching                                                        |
| `bun run check`                  | Lint, typecheck and test; run before committing                                            |
| `bun run test`                   | Unit tests and full-app tests in an in-memory terminal, against a fake API                 |
| `bun run typecheck`              | `tsc --noEmit` for the CLI and the server                                                  |
| `bun run lint` / `format`        | [Biome](https://biomejs.dev) lint and format check / apply fixes                           |
| `bun run screenshots`            | Re-renders `docs/screenshots/*.png` (needs Edge or Chrome; set `BROWSER_PATH` to override) |

## Deploying the server

The server is a single Bun process; state lives in Postgres.

```sh
docker build -t nightcode-server .
docker run --env-file .env -p 3000:3000 nightcode-server
```

Run `bun run --cwd packages/database db:deploy` against the production database before starting a new version. Without Docker: `bun run --cwd packages/server start`.

- `GET /health` says the process is up; `GET /ready` also checks the database and returns 503 while shutting down, so a load balancer stops sending traffic.
- On `SIGTERM` the server stops taking requests, waits for streaming replies to finish (up to `SHUTDOWN_TIMEOUT_MS`), then disconnects from the database.
- Every response carries an `X-Request-Id`, which is also in the logs and in error responses.
- Rate limits are kept in memory per process. With several instances, put the limits in a shared store (such as Redis) or at the load balancer.
- CI (`.github/workflows/ci.yml`) runs `bun run check` and builds the Docker image.

## Using it

Type a prompt and press Enter to start a session. The reply streams in as markdown with the agent's reasoning and tool activity; press Esc to stop it. The status bar shows the mode, model and effort, and in a session how full the context is and the credits used.

| Key             | Action                                                                                  |
| --------------- | --------------------------------------------------------------------------------------- |
| `/`             | Open the command menu; type to filter by name or description                            |
| `@`             | Mention a file or folder; type to filter, Enter or Tab to insert                        |
| `Tab`           | Switch between **Build** and **Plan** mode; in a menu, complete the selection           |
| `↑` `↓` / mouse | Move the selection in menus and pickers; in the prompt, recall earlier prompts          |
| `Enter`         | Send the prompt, run the selected command, or pick the selected item                    |
| `Shift+Enter`   | New line in the prompt                                                                  |
| `Esc`           | Close the menu or dialog; stop a streaming reply                                        |
| `Ctrl+C`        | Close the top-most layer, then clear the prompt; on an empty prompt press twice to quit |

| Command              | What it does                                                     |
| -------------------- | ---------------------------------------------------------------- |
| `/new`               | Go back to the home screen for a new conversation                |
| `/sessions`          | Reopen a past session                                            |
| `/agents`            | Pick Build (edits files, runs commands) or Plan (read-only) mode |
| `/models`            | Pick a model (see below)                                         |
| `/effort`            | How hard the model thinks: low to max, or the model's default    |
| `/undo`              | Put back the files the agent changed in the last turn            |
| `/compact`           | Replace the conversation with a summary to free up context       |
| `/theme`             | Pick one of 32 color themes with live preview                    |
| `/login`, `/logout`  | Sign in through the browser, or sign out                         |
| `/upgrade`, `/usage` | Buy credits, or open the billing portal                          |
| `/exit`              | Quit                                                             |

Theme, mode, model and effort are saved to `~/.nightcode/preferences.json`, prompt history to `~/.nightcode/history.json`, and the sign-in token to `~/.nightcode/auth.json` (owner-only permissions on macOS and Linux).

When the context is 80% full, the conversation is compacted before the next prompt is sent.

### Permissions

Reading and searching run without asking. Before the agent edits a file or runs a command, it shows the diff or the command and asks:

1. **Yes**: run it once.
2. **Yes, and always**: for a command, save a rule for this project; for edits, allow all file edits until you quit.
3. **No** (or Esc): stop the agent and tell it you said no, so you can say what to do instead.

Rules live in `.nightcode/settings.json` in the project, in the same format as Claude Code:

```json
{
  "permissions": {
    "allow": ["bash(bun test:*)", "bash(git status)", "editFile"],
    "deny": ["bash(rm:*)", "readFile(.env)"]
  }
}
```

`tool` covers every call of a tool, `bash(cmd)` one exact command, and `bash(prefix:*)` every command that starts with `prefix`. A prefix rule never allows commands that chain or redirect (`&&`, `;`, `|`, `>`, `$(…)`). Deny rules win over everything, read-only tools included.

`/undo` restores files changed by `writeFile` and `editFile`; changes made by shell commands are not tracked.

### Project context

With each session the CLI sends the working directory, platform, shell, date, git branch and a short `git status`, and the project's `AGENTS.md` (or `CLAUDE.md`) as instructions for the model. These are collected once per session, so the system prompt stays the same and is cached (Anthropic models cache the system prompt and conversation, which cuts the cost of every later step).

### Models

The catalog lives in [`packages/shared/src/models.ts`](packages/shared/src/models.ts), with pricing used for credits. The default is **Claude Opus 5.5**.

| Model                                     | Provider  | Notes                                                |
| ----------------------------------------- | --------- | ---------------------------------------------------- |
| `claude-opus-5-5`                         | Anthropic | Default; adaptive thinking, `high` effort by default |
| `claude-sonnet-5-5`                       | Anthropic | Adaptive thinking, `medium` effort by default        |
| `claude-haiku-5-5`                        | Anthropic | Adaptive thinking                                    |
| `gpt-5.4`, `gpt-5.4-mini`, `gpt-5.4-nano` | OpenAI    | Effort low to high; reasoning summaries on `gpt-5.4` |

Claude models take effort `low`, `medium`, `high`, `xhigh` and `max`. Credits are charged per model call from the provider's token counts, with cache reads and writes at their own prices.

Per-model provider options are in [`packages/server/src/lib/models.ts`](packages/server/src/lib/models.ts). The CLI's names and descriptions for each model are in `packages/cli/src/config/models.ts`; a type error flags a catalog model without one.

### Agent tools

The server tells the model which tools exist; the CLI runs them in the directory it was started in and rejects paths outside it.

| Tool            | Mode         | Description                                                  |
| --------------- | ------------ | ------------------------------------------------------------ |
| `readFile`      | Plan + Build | Read a file (truncated when large)                           |
| `listDirectory` | Plan + Build | List a directory                                             |
| `glob`          | Plan + Build | Find files by pattern, skipping `node_modules`               |
| `grep`          | Plan + Build | Search file contents with a regex                            |
| `writeFile`     | Build        | Create or overwrite a file                                   |
| `editFile`      | Build        | Replace an exact, unique string in a file                    |
| `bash`          | Build        | Run a shell command (30 s default timeout, output truncated) |

## API

| Route                                            | Description                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------- |
| `GET /sessions`                                  | List your sessions, newest first (`?limit=` and `?cursor=` to page)       |
| `GET /sessions/:id`                              | Load a session with its messages                                          |
| `POST /sessions`                                 | Create a session                                                          |
| `PATCH /sessions/:id`, `DELETE /sessions/:id`    | Rename or delete a session                                                |
| `POST /chat`                                     | Send messages for a session; streams the reply (AI SDK UI message stream) |
| `POST /chat/compact`                             | Summarize a session's conversation and replace it with the summary        |
| `GET /health`, `GET /ready`                      | Liveness, and readiness (checks the database)                             |
| `GET /auth/callback`                             | OAuth redirect target for `/login`                                        |
| `POST /billing/checkout`, `POST /billing/portal` | Polar checkout and customer portal links                                  |

## CLI architecture (`packages/cli`)

```
src/
  index.tsx              Entry point: renderer, crash-safe shutdown
  app.tsx                <App>: error boundary, router, providers
  screens/               home, new-session (creates it), session (chat)
  commands/              Slash commands: registry, matching, runner
  config/                Agent modes and model names
  components/
    input-bar/             Prompt, command menu, @mention menu and their hooks
    messages/              User prompt, streamed reply, summary, error
    dialogs/               Pickers: theme, agent, model, effort, sessions
    approval-prompt.tsx    Asks before an edit or command runs
    file-diff.tsx          Unified diff with syntax highlighting
    markdown.tsx           Markdown replies
    session-shell.tsx      Conversation layout with the prompt docked below
    transcript.tsx         Scrolling message list
    dialog-search-list.tsx Reusable filterable pick list
    error-boundary.tsx     Crash screen instead of a broken terminal
  hooks/
    use-chat.ts            AI SDK chat: streaming, interrupt, approvals, compact, undo
    use-list-selection.ts  Shared ↑/↓ selection + scroll-into-view
  lib/
    api-client.ts          Typed Hono client (adds the auth token)
    local-tools.ts         Runs the agent's tools inside the project; edit previews
    permissions.ts         Allow/deny rules; project-settings.ts reads and saves them
    checkpoints.ts         File snapshots per turn for /undo
    history.ts             Prompt history
    project-context.ts     Git state and AGENTS.md for the system prompt
    usage.ts               Context and credit totals for the status bar
    mentions.ts            Finding and completing @mentions
    auth.ts, oauth.ts      Sign-in token storage and the browser flow
    preferences.ts         Validated preferences file
  providers/             App-wide React context
    keyboard-layer.tsx     Which layer owns the keyboard; Ctrl+C routing
    prompt-config.tsx      Agent mode, model and effort, saved to preferences
    permissions.tsx        Approval queue and session-only rules
    session-actions.tsx    /compact and /undo for the open session
    theme.tsx              Current theme, persistent set + session-only preview
    dialog.tsx, toast.tsx  Overlays
  theme/                 Theme types and the palette list
test/
  app.test.tsx           Drives the real app with simulated keys and mouse
  fake-server.ts         Stands in for the API: sessions and streamed replies
  unit.test.ts           Commands, config, mentions, themes, preferences
  features.test.ts       Permission rules, edits and undo, history, usage
  local-tools.test.ts    grep, paths and the shell on each OS
  resilience.test.tsx    Error boundary and failing commands
scripts/screenshots.tsx  Renders app states to PNG
```

**Keyboard layers.** The prompt (`base`), command menu (`command`), mention menu (`mention`), approval prompt (`approval`) and dialogs (`dialog`) each register a layer. Only the top layer receives keys, and `Ctrl+C` walks down the stack until a layer handles it.

**Errors.** A render error shows a crash screen instead of a half-drawn terminal. Uncaught errors, unhandled rejections and `SIGTERM` restore the terminal before the process exits. A failing slash command shows an error toast.

**Adding a command.** Append an entry to `src/commands/registry.tsx`. An `action` receives `{ exit, toast, dialog, promptConfig, navigate, pathname, session }` (`session` has `compact` and `undo`, and is null outside a session); a thrown error or rejected promise becomes an error toast. A command without an action is inserted into the prompt as `/name ` so the user can type arguments.

**Adding a theme.** Add a `defineTheme("Name", { ... })` entry to `src/theme/themes.ts`. The unit tests check that names are unique and colors are valid hex.

## License

[MIT](LICENSE) © Hilthon
