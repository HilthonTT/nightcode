import type { sentry } from "@sentry/hono/bun";
import type { Env } from "./env";

type SentryOptions = Parameters<typeof sentry>[1];

/** Sentry settings; reporting is off unless SENTRY_DSN is set. */
export function sentryOptions(
  env: Env & { SENTRY_DSN: string },
): SentryOptions {
  return {
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate:
      env.SENTRY_TRACES_SAMPLE_RATE ??
      (env.NODE_ENV === "production" ? 0.1 : 1),
    enableLogs: true,
    // Requests carry users' source code and prompts: never send bodies,
    // cookies or tokens.
    sendDefaultPii: false,
    beforeSend(event) {
      if (event.request) {
        delete event.request.data;
        delete event.request.cookies;
        if (event.request.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.Authorization;
        }
      }
      return event;
    },
  };
}
