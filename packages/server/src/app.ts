import { sentry } from "@sentry/hono/bun";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { getEnv } from "./env";
import { sentryOptions } from "./instrument";
import { logger } from "./lib/logger";
import { rateLimit } from "./middleware/rate-limit";
import { type AuthenticatedEnv, requireAuth } from "./middleware/require-auth";
import auth from "./routes/auth";
import billing from "./routes/billing";
import chat from "./routes/chat";
import health, { type HealthChecks } from "./routes/health";
import sessions from "./routes/sessions";

const KB = 1024;
const MB = 1024 * KB;

/** Chat requests carry tool output; everything else is small. */
const CHAT_BODY_LIMIT = 8 * MB;
const DEFAULT_BODY_LIMIT = 256 * KB;

type AppOptions = {
  checks: HealthChecks;
};

const userKey = (c: Context) => c.get("userId") as string | undefined;

const tooLarge = (c: Context) =>
  c.json({ error: "Request body too large" }, 413);

export function createApp({ checks }: AppOptions) {
  const env = getEnv();
  const app = new Hono<
    AuthenticatedEnv & { Variables: { requestId: string } }
  >();

  const sentryDsn = env.SENTRY_DSN;
  if (sentryDsn) {
    app.use(sentry(app, sentryOptions({ ...env, SENTRY_DSN: sentryDsn })));
  }
  app.use(requestId());
  app.use(secureHeaders());

  // One line per request: method, path, status, time, who.
  app.use(async (c, next) => {
    const start = performance.now();
    await next();
    if (c.req.path === "/health") {
      return;
    }
    logger.info("request", {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
      requestId: c.get("requestId"),
      userId: c.get("userId"),
    });
  });

  app.use(
    "/chat/*",
    bodyLimit({ maxSize: CHAT_BODY_LIMIT, onError: tooLarge }),
  );
  app.use("*", async (c, next) =>
    c.req.path.startsWith("/chat")
      ? next()
      : bodyLimit({ maxSize: DEFAULT_BODY_LIMIT, onError: tooLarge })(c, next),
  );

  app.onError((error, c) => {
    const requestId = c.get("requestId");
    if (error instanceof HTTPException) {
      logger.warn("Handled HTTP error", {
        status: error.status,
        message: error.message,
        path: c.req.path,
        requestId,
      });
      return c.json(
        { error: error.message || "Request failed", requestId },
        error.status,
      );
    }

    // The Sentry middleware reports this error.
    logger.error("Unhandled server error", {
      path: c.req.path,
      method: c.req.method,
      requestId,
      error,
    });
    return c.json({ error: "Internal server error", requestId }, 500);
  });

  app.notFound((c) => c.json({ error: "Not found" }, 404));

  const protectedPaths = [
    "/sessions/*",
    "/sessions",
    "/chat/*",
    "/chat",
    "/billing/checkout",
    "/billing/portal",
  ];
  for (const path of protectedPaths) {
    app.use(path, requireAuth);
  }

  const minute = 60_000;
  const chatLimit = rateLimit({
    name: "chat",
    limit: env.RATE_LIMIT_CHAT_PER_MINUTE,
    windowMs: minute,
    key: userKey,
  });
  app.use("/chat", chatLimit);
  app.use("/chat/*", chatLimit);
  const apiLimit = rateLimit({
    name: "api",
    limit: env.RATE_LIMIT_PER_MINUTE,
    windowMs: minute,
    key: userKey,
  });
  for (const path of ["/sessions", "/sessions/*", "/billing/*"]) {
    app.use(path, apiLimit);
  }

  return app
    .route("/", health(checks))
    .route("/sessions", sessions)
    .route("/chat", chat)
    .route("/auth", auth)
    .route("/billing", billing);
}

export type AppType = ReturnType<typeof createApp>;
