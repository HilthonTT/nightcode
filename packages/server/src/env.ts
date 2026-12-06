import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({
  path: path.resolve(import.meta.dirname, "../../../.env"),
  quiet: true,
});

const number = (fallback: number) =>
  z.coerce.number().positive().default(fallback);

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: number(3000),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  CLERK_SECRET_KEY: z.string().min(1, "CLERK_SECRET_KEY is required"),
  CLERK_PUBLISHABLE_KEY: z.string().min(1, "CLERK_PUBLISHABLE_KEY is required"),
  POLAR_ACCESS_TOKEN: z.string().min(1, "POLAR_ACCESS_TOKEN is required"),
  POLAR_PRODUCT_ID: z.string().min(1, "POLAR_PRODUCT_ID is required"),
  POLAR_CREDITS_METER_ID: z
    .string()
    .min(1, "POLAR_CREDITS_METER_ID is required"),
  POLAR_SERVER: z.enum(["sandbox", "production"]).default("sandbox"),
  /** Leave empty to turn Sentry off. */
  SENTRY_DSN: z.string().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).optional(),
  /** Chat requests (agent steps) per user per minute. */
  RATE_LIMIT_CHAT_PER_MINUTE: number(60),
  /** Other API requests per user per minute. */
  RATE_LIMIT_PER_MINUTE: number(300),
  /** Longest a single model call may run. */
  MAX_STEP_DURATION_MS: number(10 * 60_000),
  /** How long shutdown waits for open requests (e.g. streaming replies). */
  SHUTDOWN_TIMEOUT_MS: number(30_000),
});

export type Env = z.infer<typeof envSchema>;

/** Parses the environment, listing every problem at once. */
export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid server environment:\n${problems}`);
  }
  if (!result.data.ANTHROPIC_API_KEY && !result.data.OPENAI_API_KEY) {
    throw new Error(
      "Invalid server environment:\n  - Set ANTHROPIC_API_KEY or OPENAI_API_KEY (or both)",
    );
  }
  return result.data;
}

let cached: Env | undefined;

/** The validated environment; parsed on first use. */
export function getEnv(): Env {
  cached ??= parseEnv();
  return cached;
}
