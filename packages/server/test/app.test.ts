import { beforeEach, describe, expect, mock, test } from "bun:test";
import { MockLanguageModelV4 } from "ai/test";
import { createFakeDb, createFakePolar, fakeAuth } from "./fake-deps";

// The environment and module mocks must exist before the app is imported.
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test/test",
  ANTHROPIC_API_KEY: "test",
  CLERK_SECRET_KEY: "test",
  CLERK_PUBLISHABLE_KEY: "test",
  POLAR_ACCESS_TOKEN: "test",
  POLAR_PRODUCT_ID: "test",
  POLAR_CREDITS_METER_ID: "test",
  SENTRY_DSN: "",
});

type LanguageModelV4StreamPart =
  Awaited<
    ReturnType<MockLanguageModelV4["doStream"]>
  >["stream"] extends ReadableStream<infer Part>
    ? Part
    : never;

const fakeDb = createFakeDb();
const polar = createFakePolar();

const usage = (input: number, output: number, cacheRead = 0) => ({
  inputTokens: {
    total: input,
    noCache: input - cacheRead,
    cacheRead,
    cacheWrite: 0,
  },
  outputTokens: { total: output, text: output, reasoning: 0 },
});

let model = createReplyModel("Hello from the model");

function createReplyModel(text: string) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream<LanguageModelV4StreamPart>({
        start(controller) {
          const parts: LanguageModelV4StreamPart[] = [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t1" },
            { type: "text-delta", id: "t1", delta: text },
            { type: "text-end", id: "t1" },
            {
              type: "finish",
              finishReason: { unified: "stop", raw: "end_turn" },
              usage: usage(200_000, 1_000, 150_000),
            },
          ];
          for (const part of parts) {
            controller.enqueue(part);
          }
          controller.close();
        },
      }),
    }),
    doGenerate: async () => ({
      content: [{ type: "text", text: "The user wants a todo app." }],
      finishReason: { unified: "stop", raw: "end_turn" },
      usage: usage(10_000, 500),
      warnings: [],
    }),
  });
}

mock.module("@nightcode/database/client", () => ({ db: fakeDb.db }));
mock.module("../src/lib/auth", () => fakeAuth);
mock.module("../src/lib/polar", () => polar.module);
mock.module("@ai-sdk/anthropic", () => ({ anthropic: () => model }));

const { createApp } = await import("../src/app");

let databaseUp = true;
const app = createApp({
  checks: {
    database: async () => {
      if (!databaseUp) {
        throw new Error("down");
      }
    },
    isShuttingDown: () => false,
  },
});

const request = (
  path: string,
  init: RequestInit & { user?: string; json?: unknown } = {},
) => {
  const headers = new Headers(init.headers);
  if (init.user !== undefined) {
    headers.set("authorization", `Bearer ${init.user}`);
  }
  if (init.json !== undefined) {
    headers.set("content-type", "application/json");
  }
  return app.request(path, {
    ...init,
    headers,
    body: init.json === undefined ? init.body : JSON.stringify(init.json),
  });
};

const userMessage = (id: string, text: string) => ({
  id,
  role: "user",
  parts: [{ type: "text", text }],
});

beforeEach(() => {
  fakeDb.sessions.clear();
  polar.state.balance = 100;
  polar.state.events.length = 0;
  databaseUp = true;
  model = createReplyModel("Hello from the model");
});

describe("health", () => {
  test("/health is always up; /ready checks the database", async () => {
    expect((await request("/health")).status).toBe(200);
    expect((await request("/ready")).status).toBe(200);
    databaseUp = false;
    expect((await request("/ready")).status).toBe(503);
  });

  test("unknown routes are a JSON 404", async () => {
    const res = await request("/nope");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Not found" });
  });

  test("responses carry security headers and a request id", async () => {
    const res = await request("/health");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});

describe("sessions", () => {
  test("need a signed-in user", async () => {
    expect((await request("/sessions")).status).toBe(401);
    expect((await request("/sessions", { user: "bad" })).status).toBe(401);
  });

  test("long titles are shortened, blank ones rejected", async () => {
    const res = await request("/sessions", {
      method: "POST",
      user: "user-a",
      json: { title: `  ${"x".repeat(500)}  ` },
    });
    expect(res.status).toBe(201);
    const session = (await res.json()) as { title: string };
    expect(session.title).toHaveLength(200);
    expect(session.title.endsWith("…")).toBe(true);

    const blank = await request("/sessions", {
      method: "POST",
      user: "user-a",
      json: { title: "   " },
    });
    expect(blank.status).toBe(400);
  });

  test("users only ever see their own sessions", async () => {
    for (const title of ["one", "two", "three"]) {
      await request("/sessions", {
        method: "POST",
        user: "user-a",
        json: { title },
      });
    }
    await request("/sessions", {
      method: "POST",
      user: "user-b",
      json: { title: "theirs" },
    });

    const list = await (
      await request("/sessions?limit=2", { user: "user-a" })
    ).json();
    expect((list as { title: string }[]).map((s) => s.title)).toEqual([
      "three",
      "two",
    ]);

    const theirs = [...fakeDb.sessions.values()].find(
      (s) => s.userId === "user-b",
    )!;
    expect(
      (await request(`/sessions/${theirs.id}`, { user: "user-a" })).status,
    ).toBe(404);
    expect(
      (
        await request(`/sessions/${theirs.id}`, {
          method: "DELETE",
          user: "user-a",
        })
      ).status,
    ).toBe(404);
    expect(fakeDb.sessions.has(theirs.id)).toBe(true);
  });

  test("can be renamed and deleted", async () => {
    const created = (await (
      await request("/sessions", {
        method: "POST",
        user: "user-a",
        json: { title: "old" },
      })
    ).json()) as { id: string };
    const renamed = await request(`/sessions/${created.id}`, {
      method: "PATCH",
      user: "user-a",
      json: { title: "new" },
    });
    expect(renamed.status).toBe(200);
    expect(fakeDb.sessions.get(created.id)?.title).toBe("new");

    await request(`/sessions/${created.id}`, {
      method: "DELETE",
      user: "user-a",
    });
    expect(fakeDb.sessions.has(created.id)).toBe(false);
  });

  test("creating one needs credits", async () => {
    polar.state.balance = 0;
    const res = await request("/sessions", {
      method: "POST",
      user: "user-a",
      json: { title: "t" },
    });
    expect(res.status).toBe(402);
  });

  test("oversized bodies are refused", async () => {
    const res = await request("/sessions", {
      method: "POST",
      user: "user-a",
      json: { title: "x".repeat(300 * 1024) },
    });
    expect(res.status).toBe(413);
  });
});

describe("chat", () => {
  async function createSession(user = "user-a") {
    const res = await request("/sessions", {
      method: "POST",
      user,
      json: { title: "chat" },
    });
    return ((await res.json()) as { id: string }).id;
  }

  const context = {
    platform: "linux",
    shell: "bash",
    cwd: "/home/ana/app",
    date: "2026-12-06",
    gitBranch: "main",
    gitStatus: " M src/app.ts",
    instructions: "Use tabs.",
  };

  test("rejects system messages, too many messages and unknown models", async () => {
    const id = await createSession();
    const send = (body: object) =>
      request("/chat", {
        method: "POST",
        user: "user-a",
        json: { id, mode: "BUILD", model: "claude-opus-5-5", ...body },
      });

    expect(
      (
        await send({
          messages: [{ ...userMessage("m1", "hi"), role: "system" }],
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await send({
          messages: Array.from({ length: 5 }, (_, i) =>
            userMessage(`m${i}`, "hi"),
          ),
        })
      ).status,
    ).toBe(400);
    expect(
      (await send({ messages: [userMessage("m1", "hi")], model: "gpt-9" }))
        .status,
    ).toBe(400);
  });

  test("streams a reply with project context, caching, effort and billing", async () => {
    const id = await createSession();
    const res = await request("/chat", {
      method: "POST",
      user: "user-a",
      json: {
        id,
        mode: "BUILD",
        model: "claude-opus-5-5",
        effort: "low",
        context,
        messages: [userMessage("m1", "Build me a todo app")],
      },
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("Hello from the model");

    const call = model.doStreamCalls[0]!;
    const [system, ...messages] = call.prompt;
    expect(system?.role).toBe("system");
    expect(String(system?.content)).toContain(
      "Working directory: /home/ana/app",
    );
    expect(String(system?.content)).toContain("Use tabs.");
    const cache = { anthropic: { cacheControl: { type: "ephemeral" } } };
    expect(system?.providerOptions).toEqual(cache);
    expect(messages.at(-1)?.providerOptions).toEqual(cache);
    expect(call.providerOptions?.anthropic).toMatchObject({ effort: "low" });

    // The finish metadata tells the CLI how full the context is and the cost.
    expect(body).toContain('"contextTokens":201000');

    // Saved, and billed once with cache reads at the cache price.
    const saved = fakeDb.sessions.get(id)?.messages as { role: string }[];
    expect(saved.map((m) => m.role)).toEqual(["user", "assistant"]);
    await Bun.sleep(10);
    expect(polar.state.events).toHaveLength(1);
    expect(polar.state.events[0]!.eventId).toMatch(/^chat-messages:.+:1$/);
    // 50K uncached × $4 + 150K cached × $0.20 + 1K out × $20 = $0.25 → 25 credits
    expect(polar.state.events[0]!.credits).toBe(25);
  });

  test("uses the model's default effort when none is picked", async () => {
    const id = await createSession();
    await (
      await request("/chat", {
        method: "POST",
        user: "user-a",
        json: {
          id,
          mode: "PLAN",
          model: "claude-opus-5-5",
          messages: [userMessage("m1", "Plan it")],
        },
      })
    ).text();
    expect(model.doStreamCalls[0]!.providerOptions?.anthropic).toMatchObject({
      effort: "high",
    });
  });

  test("another user's session is not found", async () => {
    const id = await createSession("user-b");
    const res = await request("/chat", {
      method: "POST",
      user: "user-a",
      json: {
        id,
        mode: "BUILD",
        model: "claude-opus-5-5",
        messages: [userMessage("m1", "hi")],
      },
    });
    expect(res.status).toBe(404);
  });

  test("/chat/compact replaces the history with a billed summary", async () => {
    const id = await createSession();
    const tooShort = await request("/chat/compact", {
      method: "POST",
      user: "user-a",
      json: { id, model: "claude-opus-5-5" },
    });
    expect(tooShort.status).toBe(400);

    fakeDb.sessions.get(id)!.messages = [
      userMessage("m1", "Build me a todo app"),
      {
        id: "a1",
        role: "assistant",
        parts: [{ type: "text", text: "On it" }],
      },
    ];
    const res = await request("/chat/compact", {
      method: "POST",
      user: "user-a",
      json: { id, model: "claude-opus-5-5" },
    });
    expect(res.status).toBe(200);
    const { messages } = (await res.json()) as {
      messages: { role: string; parts: { text: string }[] }[];
    };
    expect(messages).toHaveLength(1);
    expect(messages[0]!.role).toBe("user");
    expect(messages[0]!.parts[0]!.text).toContain("The user wants a todo app.");
    expect(fakeDb.sessions.get(id)?.messages).toEqual(messages);
    expect(polar.state.events[0]!.eventId).toStartWith(`compact:${id}:`);
  });
});

describe("auth callback", () => {
  const state = (payload: unknown) =>
    `${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`;

  test("only redirects to the CLI on a local high port", async () => {
    const ok = await request(
      `/auth/callback?code=abc&state=${state({ port: 4567 })}`,
    );
    expect(ok.status).toBe(302);
    const location = new URL(ok.headers.get("location")!);
    expect(location.origin).toBe("http://127.0.0.1:4567");
    expect(location.pathname).toBe("/callback");
    expect(location.searchParams.get("code")).toBe("abc");

    for (const port of [80, 4567.5, "4567", 70000]) {
      const bad = await request(
        `/auth/callback?code=abc&state=${state({ port })}`,
      );
      expect(bad.status).toBe(400);
    }
  });

  test("passes a sign-in error on to the CLI so it stops waiting", async () => {
    const res = await request(
      `/auth/callback?error=access_denied&error_description=No+thanks&state=${state({ port: 4567 })}`,
    );
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    expect(location.searchParams.get("error")).toBe("access_denied");
    expect(location.searchParams.get("error_description")).toBe("No thanks");
    expect(location.searchParams.has("code")).toBe(false);
  });
});
