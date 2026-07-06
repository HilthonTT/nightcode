# nightcode

A terminal-based AI coding agent — a rich TUI chat interface backed by a lightweight HTTP API.

> Built while following the [CodeWithAntonio tutorial](https://www.youtube.com/watch?v=k_D_C3ExypU).

## Overview

nightcode is a [Bun](https://bun.sh) monorepo split into three workspace packages:

| Package | Description |
| --- | --- |
| [`@nightcode/cli`](packages/cli) | The terminal UI, built with [OpenTUI](https://github.com/sst/opentui) + React and `react-router`. Provides the chat interface, a slash-command menu, dialogs, toasts, and 30+ color themes. |
| [`@nightcode/server`](packages/server) | A [Hono](https://hono.dev) HTTP API exposing session routes. Currently a mock backend for local development. |
| [`@nightcode/shared`](packages/shared) | Shared [Zod](https://zod.dev) schemas and supported-model definitions used by both the CLI and server, wired together with a type-safe Hono RPC client. |

## Requirements

- [Bun](https://bun.sh) `>= 1.3`

## Getting started

```bash
# Install dependencies (from the repo root)
bun install
```

The CLI talks to the server over HTTP, so run both in separate terminals:

```bash
# Terminal 1 — start the API (http://localhost:3000)
bun run dev:server

# Terminal 2 — start the terminal UI
bun run dev:cli
```

Both scripts run in watch mode and reload on change.

### Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `API_URL` | `http://localhost:3000` | Base URL the CLI uses to reach the server. |

## Features

- **Interactive TUI** — full-screen terminal chat rendered with OpenTUI and React, routed with an in-memory `react-router`.
- **Slash commands** — a fuzzy command menu (`/new`, `/models`, `/theme`, `/sessions`, `/login`, and more).
- **Themes** — 30+ built-in color themes (Nightfox by default), switchable live via `/theme`.
- **Session API** — create, list, and load sessions through the Hono server.
- **Shared types** — request/response and streaming-event schemas validated with Zod and shared end-to-end for full type safety.

## Project structure

```
nightcode/
├── packages/
│   ├── cli/        # OpenTUI + React terminal client
│   │   └── src/
│   │       ├── components/   # header, input bar, messages, command menu, dialogs…
│   │       ├── screens/      # home, new-session, session
│   │       ├── providers/    # theme, dialog, toast, keyboard-layer
│   │       ├── layouts/      # root layout + themed root
│   │       ├── lib/          # api-client, http-errors
│   │       └── theme.ts      # color theme definitions
│   ├── server/     # Hono API
│   │   └── src/
│   │       ├── index.ts      # app entry (port 3000)
│   │       └── routes/       # session routes
│   └── shared/     # Zod schemas + model catalog
│       └── src/
│           ├── models.ts     # supported chat models + pricing
│           └── schemas.ts    # message + chat-stream event schemas
├── package.json    # workspace root + dev scripts
└── tsconfig.base.json
```

## Supported models

Model definitions live in [`packages/shared/src/models.ts`](packages/shared/src/models.ts) and cover Anthropic (`claude-*`) and OpenAI (`gpt-*`) models, each with pricing metadata. The default model is `claude-opus-4-6`.

## License

[MIT](LICENSE) © Hilthon
