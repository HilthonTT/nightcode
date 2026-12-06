import { describe, expect, test } from "bun:test";
import { findSupportedChatModel, resolveEffort } from "@nightcode/shared";
import type { LanguageModelUsage } from "ai";
import { Hono } from "hono";
import { parseEnv } from "../src/env";
import { calculateCreditsForUsage } from "../src/lib/credits";
import { rateLimit } from "../src/middleware/rate-limit";
import { buildSystemPrompt } from "../src/system-prompt";

const usage = (
  input: number,
  output: number,
  cache: { read?: number; write?: number } = {},
): LanguageModelUsage =>
  ({
    inputTokens: input,
    outputTokens: output,
    inputTokenDetails: {
      noCacheTokens: input - (cache.read ?? 0) - (cache.write ?? 0),
      cacheReadTokens: cache.read,
      cacheWriteTokens: cache.write,
    },
    outputTokenDetails: { textTokens: output, reasoningTokens: 0 },
    totalTokens: input + output,
  }) as LanguageModelUsage;

const credits = (model: string, u: LanguageModelUsage) =>
  calculateCreditsForUsage({
    provider: findSupportedChatModel(model)!.provider,
    model,
    usage: u,
  }).credits;

describe("credits", () => {
  test("cache reads and writes are billed at their own prices", () => {
    // Opus 5.5: 1M uncached input = $4 = 400 credits.
    expect(credits("claude-opus-5-5", usage(1_000_000, 0))).toBe(400);
    // All read from cache: $0.20.
    expect(
      credits("claude-opus-5-5", usage(1_000_000, 0, { read: 1_000_000 })),
    ).toBe(20);
    // All written to cache: $5.
    expect(
      credits("claude-opus-5-5", usage(1_000_000, 0, { write: 1_000_000 })),
    ).toBe(500);
  });

  test("Haiku prompts over 100K tokens use the long-context prices", () => {
    // 100K × $0.10 = $0.01 → 1 credit
    expect(credits("claude-haiku-5-5", usage(100_000, 0))).toBe(1);
    // 200K × $0.50 = $0.10 → 10 credits
    expect(credits("claude-haiku-5-5", usage(200_000, 0))).toBe(10);
  });
});

describe("effort", () => {
  test("uses the pick when the model takes it, else the model default", () => {
    expect(resolveEffort("claude-opus-5-5", "max")).toBe("max");
    expect(resolveEffort("claude-opus-5-5", undefined)).toBe("high");
    expect(resolveEffort("gpt-5.4", "max")).toBeUndefined();
    expect(resolveEffort("gpt-5.4", "low")).toBe("low");
  });
});

describe("env", () => {
  test("lists every missing setting at once", () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL[\s\S]*CLERK_SECRET_KEY[\s\S]*POLAR_ACCESS_TOKEN/,
    );
  });

  test("needs at least one model provider", () => {
    const base = {
      DATABASE_URL: "postgresql://x",
      CLERK_SECRET_KEY: "x",
      CLERK_PUBLISHABLE_KEY: "x",
      POLAR_ACCESS_TOKEN: "x",
      POLAR_PRODUCT_ID: "x",
      POLAR_CREDITS_METER_ID: "x",
    };
    expect(() => parseEnv(base)).toThrow("ANTHROPIC_API_KEY or OPENAI_API_KEY");
    const env = parseEnv({ ...base, OPENAI_API_KEY: "x", PORT: "8080" });
    expect(env.PORT).toBe(8080);
    expect(env.POLAR_SERVER).toBe("sandbox");
  });
});

describe("rateLimit", () => {
  test("allows the limit per window, then answers 429 with Retry-After", async () => {
    const app = new Hono()
      .use(
        rateLimit({
          name: "test",
          limit: 2,
          windowMs: 60_000,
          key: (c) => c.req.header("x-user"),
        }),
      )
      .get("/", (c) => c.text("ok"));
    const hit = (user: string) =>
      app.request("/", { headers: { "x-user": user } });

    expect((await hit("a")).status).toBe(200);
    expect((await hit("a")).status).toBe(200);
    const limited = await hit("a");
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    // Each user has their own window.
    expect((await hit("b")).status).toBe(200);
  });
});

describe("system prompt", () => {
  test("adds the environment and project instructions when given", () => {
    const prompt = buildSystemPrompt({
      mode: "BUILD",
      context: {
        platform: "win32",
        shell: "powershell",
        cwd: "C:/code/app",
        date: "2026-12-06",
        gitStatus: "",
      },
    });
    expect(prompt).toContain("Shell for the bash tool: powershell");
    expect(prompt).toContain("(clean)");
    expect(prompt).not.toContain("Project instructions");
    expect(buildSystemPrompt({ mode: "PLAN" })).not.toContain("Environment");
  });
});
