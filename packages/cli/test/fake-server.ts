/**
 * Stands in for @nightcode/server in UI tests: answers the session routes and
 * streams canned chat replies in the AI SDK's UI message stream format.
 */

export type FakeSession = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: unknown[];
};

export type RecordedRequest = {
  method: string;
  path: string;
  body: unknown;
};

export type FakeServerOptions = {
  sessions?: FakeSession[];
  /** Text of every chat reply. */
  reply?: string;
  /** Reasoning shown before the reply text. */
  reasoning?: string;
  /** Make POST /sessions fail with this error message. */
  createError?: string;
  /** Keep chat replies open until `release()` is called. */
  holdReplies?: boolean;
  /** The agent calls this tool on each step before it answers. */
  toolCall?: { toolName: string; input: unknown };
  /** How many steps call `toolCall` before the text reply (default 1). */
  toolSteps?: number;
  /** Prompt plus output reported for each step (drives the usage display). */
  contextTokens?: number;
  /** Credits reported for each step. */
  credits?: number;
};

export function fakeSession(
  id: string,
  title: string,
  messages: unknown[] = [],
): FakeSession {
  const createdAt = "2026-12-01T09:30:00.000Z";
  return { id, title, createdAt, updatedAt: createdAt, messages };
}

export function createFakeServer(options: FakeServerOptions = {}) {
  const sessions = new Map(
    (options.sessions ?? []).map((session) => [session.id, session]),
  );
  const requests: RecordedRequest[] = [];
  let nextId = 1;
  const held: Array<() => void> = [];

  const json = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { "content-type": "application/json" },
    });

  // Steps taken on the current prompt, to decide between tool call and text.
  let step = 0;
  let replyId = "";

  const chatReply = (
    body: {
      mode?: string;
      model?: string;
      messages?: { role: string }[];
    },
    signal: AbortSignal,
  ) => {
    const metadata = { mode: body.mode, model: body.model };
    const continuing = body.messages?.at(-1)?.role === "assistant";
    if (continuing) {
      step++;
    } else {
      step = 0;
      replyId = `reply-${nextId++}`;
    }
    const callTool =
      options.toolCall !== undefined && step < (options.toolSteps ?? 1);
    const content = callTool
      ? [
          {
            type: "tool-input-available",
            toolCallId: `call-${nextId++}`,
            toolName: options.toolCall!.toolName,
            input: options.toolCall!.input,
          },
        ]
      : [
          ...(options.reasoning
            ? [
                { type: "reasoning-start", id: "r1" },
                { type: "reasoning-delta", id: "r1", delta: options.reasoning },
                { type: "reasoning-end", id: "r1" },
              ]
            : []),
          { type: "text-start", id: "t1" },
          {
            type: "text-delta",
            id: "t1",
            delta: options.reply ?? "Hello from the agent",
          },
          { type: "text-end", id: "t1" },
        ];
    const chunks = [
      {
        type: "start",
        messageId: replyId,
        messageMetadata: metadata,
      },
      { type: "start-step" },
      ...content,
      { type: "finish-step" },
      {
        type: "finish",
        finishReason: callTool ? "tool-calls" : "stop",
        messageMetadata: {
          ...metadata,
          durationMs: 1200,
          ...(options.contextTokens !== undefined
            ? { contextTokens: options.contextTokens }
            : {}),
          ...(options.credits !== undefined
            ? { credits: options.credits }
            : {}),
        },
      },
    ];
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const finish = () => {
          for (const chunk of chunks) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`),
            );
          }
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          controller.close();
        };
        if (!options.holdReplies) {
          finish();
          return;
        }
        held.push(finish);
        // Like a real fetch: aborting the request ends the body.
        signal.addEventListener("abort", () =>
          controller.error(new DOMException("Aborted", "AbortError")),
        );
      },
    });
    return new Response(stream, {
      headers: {
        "content-type": "text/event-stream",
        "x-vercel-ai-ui-message-stream": "v1",
      },
    });
  };

  const handle = async (request: Request): Promise<Response> => {
    const { pathname } = new URL(request.url);
    const text = request.method === "GET" ? "" : await request.text();
    const body = text ? JSON.parse(text) : undefined;
    requests.push({ method: request.method, path: pathname, body });

    if (pathname === "/sessions" && request.method === "GET") {
      return json(
        [...sessions.values()].map(({ id, title, createdAt }) => ({
          id,
          title,
          createdAt,
        })),
      );
    }
    if (pathname === "/sessions" && request.method === "POST") {
      if (options.createError) {
        return json({ error: options.createError }, 500);
      }
      const session = fakeSession(`session-${nextId++}`, body.title);
      sessions.set(session.id, session);
      return json(session, 201);
    }
    const sessionMatch = /^\/sessions\/([^/]+)$/.exec(pathname);
    if (sessionMatch && request.method === "GET") {
      const session = sessions.get(sessionMatch[1]!);
      return session
        ? json(session)
        : json({ error: "Session not found" }, 404);
    }
    if (pathname === "/chat/compact" && request.method === "POST") {
      const session = sessions.get(body.id);
      if (!session) {
        return json({ error: "Session not found" }, 404);
      }
      const summary = {
        id: `summary-${nextId++}`,
        role: "user",
        parts: [
          {
            type: "text",
            text: "Summary of the conversation so far:\n\nThe user asked for things.",
          },
        ],
        metadata: { summary: true },
      };
      session.messages = [summary];
      return json({ messages: [summary] });
    }
    if (pathname === "/chat" && request.method === "POST") {
      return chatReply(body, request.signal);
    }
    return json(
      { error: `No fake route for ${request.method} ${pathname}` },
      404,
    );
  };

  const fetch = (async (input: string | URL | Request, init?: RequestInit) =>
    handle(
      input instanceof Request
        ? new Request(input, init)
        : new Request(String(input), init),
    )) as typeof globalThis.fetch;

  return {
    fetch,
    requests,
    sessions,
    /** Finish replies held back by `holdReplies`. */
    release: () => {
      for (const finish of held.splice(0)) {
        finish();
      }
    },
  };
}

export type FakeServer = ReturnType<typeof createFakeServer>;
