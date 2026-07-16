# nightcode

A terminal-based AI coding agent — a rich TUI chat interface backed by an HTTP API that streams real LLM responses and runs tools against your project.

> Built while following the [CodeWithAntonio tutorial](https://www.youtube.com/watch?v=k_D_C3ExypU).

## Overview

nightcode is a [Bun](https://bun.sh) monorepo split into four workspace packages:

| Package | Description |
| --- | --- |
| [`@nightcode/cli`](packages/cli) | The terminal UI, built with [OpenTUI](https://github.com/sst/opentui) + React and `react-router`. Provides the chat interface, a slash-command menu, dialogs, toasts, and 30+ color themes. |
| [`@nightcode/server`](packages/server) | A [Hono](https://hono.dev) HTTP API. Streams model output over SSE using the [AI SDK](https://ai-sdk.dev), executes agent tools, and persists sessions. |
| [`@nightcode/shared`](packages/shared) | Shared [Zod](https://zod.dev) schemas and the supported-model catalog, wired to the CLI through a type-safe Hono RPC client. |
| [`@nightcode/database`](packages/database) | [Prisma](https://prisma.io) schema and client for Postgres — sessions and messages. |

## Requirements

- [Bun](https://bun.sh) `>= 1.3`
- A Postgres database
- An Anthropic and/or OpenAI API key

## Getting started

```bash
# Install dependencies (from the repo root)
bun install
```

Copy `.env.example` to `.env` and fill it in, then push the schema to your database:

```bash
bun run --cwd packages/database db:generate   # generate the Prisma client
bun --bun run --cwd packages/database prisma db push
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

All variables are read from a single `.env` at the repo root.

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — | Postgres connection string. Required; the server throws on startup without it. |
| `ANTHROPIC_API_KEY` | — | Required to use the `claude-*` models. |
| `OPENAI_API_KEY` | — | Required to use the `gpt-*` models. |
| `API_URL` | `http://localhost:3000` | Base URL the CLI uses to reach the server. |

## Features

- **Interactive TUI** — full-screen terminal chat rendered with OpenTUI and React, routed with an in-memory `react-router`.
- **Streaming responses** — text, reasoning, and tool activity stream live over SSE and render as they arrive.
- **Agent tools** — the model reads, searches, and edits files in the session's working directory, and runs shell commands (up to 50 steps per turn).
- **Build and Plan modes** — Plan restricts the agent to read-only tools for analysis; Build unlocks writes and `bash`. Switch with `/agents`.
- **Interrupt and resume** — stop a running turn and keep the partial answer; reopening a session whose last message has no reply automatically resumes it.
- **Persistent sessions** — sessions and messages (including reasoning and tool calls) are stored in Postgres via Prisma and can be reopened with `/sessions`.
- **Multi-provider models** — Anthropic and OpenAI models with pricing metadata and per-model thinking/reasoning options.
- **Slash commands** — a fuzzy command menu (`/new`, `/agents`, `/models`, `/theme`, `/sessions`, and more).
- **Themes** — 30+ built-in color themes (Nightfox by default), switchable live via `/theme`.
- **Error tracking** — server errors and request logs are reported to [Sentry](https://sentry.io).

## Agent tools

Tools are created per request against the session's `cwd`; file tools reject paths outside it.

| Tool | Mode | Description |
| --- | --- | --- |
| `readFile` | Plan + Build | Read a file's contents (truncated when large). |
| `listDirectory` | Plan + Build | List entries in a directory. |
| `glob` | Plan + Build | Find files matching a pattern, skipping `node_modules`. |
| `grep` | Plan + Build | Search file contents with a regex. |
| `writeFile` | Build | Create or overwrite a file. |
| `editFile` | Build | Targeted string replacement in a file. |
| `bash` | Build | Run a shell command (30s default timeout, output truncated). |

## API

| Route | Description |
| --- | --- |
| `GET /sessions` | List sessions, newest first. |
| `GET /sessions/:id` | Load a session with its messages. |
| `POST /sessions` | Create a session, optionally with an initial message. |
| `POST /chat/:sessionId` | Submit a message; streams the reply as SSE. |
| `POST /chat/:sessionId/resume` | Re-run the last unanswered user message; streams as SSE. |

Stream events (`text-delta`, `reasoning-delta`, `tool-call`, `tool-result`, `done`, `error`) are defined in [`packages/shared/src/schemas.ts`](packages/shared/src/schemas.ts) and validated on both ends.

## Project structure

```
nightcode/
├── packages/
│   ├── cli/        # OpenTUI + React terminal client
│   │   └── src/
│   │       ├── components/   # header, input bar, messages, command menu, dialogs…
│   │       ├── screens/      # home, new-session, session
│   │       ├── hooks/        # use-chat (SSE streaming, interrupt, resume)
│   │       ├── providers/    # theme, dialog, toast, keyboard-layer, prompt-config
│   │       ├── layouts/      # root layout + themed root
│   │       ├── lib/          # api-client, http-errors
│   │       └── theme.ts      # color theme definitions
│   ├── server/     # Hono API
│   │   └── src/
│   │       ├── index.ts          # app entry (port 3000, Sentry, error handling)
│   │       ├── routes/           # session + chat routes
│   │       ├── tools/            # agent tools (read, write, edit, glob, grep, bash…)
│   │       ├── lib/models.ts     # model resolution + provider options
│   │       └── system-prompt.ts  # mode-aware system prompt
│   ├── shared/     # Zod schemas + model catalog
│   │   └── src/
│   │       ├── models.ts     # supported chat models + pricing
│   │       └── schemas.ts    # message part + chat-stream event schemas
│   └── database/   # Prisma schema + client
│       ├── prisma/schema.prisma  # Session, Message, Role, Mode, MessageStatus
│       └── src/client.ts         # PrismaClient over the pg adapter
├── package.json    # workspace root + dev scripts
└── tsconfig.base.json
```

## Supported models

Model definitions live in [`packages/shared/src/models.ts`](packages/shared/src/models.ts), each with pricing metadata. The default is `claude-opus-4-6`.

| Model | Provider |
| --- | --- |
| `claude-opus-4-6` | Anthropic |
| `claude-sonnet-4-6` | Anthropic |
| `claude-haiku-4-5` | Anthropic |
| `gpt-5.4` | OpenAI |
| `gpt-5.4-mini` | OpenAI |
| `gpt-5.4-nano` | OpenAI |

Extended thinking is enabled for the Claude Opus/Sonnet models and reasoning summaries for `gpt-5.4`; see [`packages/server/src/lib/models.ts`](packages/server/src/lib/models.ts).

## Status

Auth is not implemented — sessions are created under a hardcoded `mock-user`, and `/login`, `/logout`, `/upgrade`, and `/usage` are UI placeholders that only show a toast.

## License

[MIT](LICENSE) © Hilthon
</content>
</invoke>
