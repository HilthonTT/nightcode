import { Hono } from "hono";

export type HealthChecks = {
  /** Resolves when the database answers. */
  database: () => Promise<unknown>;
  /** True once shutdown has begun: stop sending new traffic here. */
  isShuttingDown: () => boolean;
};

const READY_TIMEOUT_MS = 3000;

/** Liveness (`/health`) and readiness (`/ready`) for load balancers. */
export default function health(checks: HealthChecks) {
  return new Hono()
    .get("/health", (c) => c.json({ status: "ok" as const }))
    .get("/ready", async (c) => {
      if (checks.isShuttingDown()) {
        return c.json({ status: "shutting-down" as const }, 503);
      }
      try {
        await Promise.race([
          checks.database(),
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error("Database check timed out")),
              READY_TIMEOUT_MS,
            ),
          ),
        ]);
        return c.json({ status: "ready" as const });
      } catch {
        return c.json({ status: "database-unavailable" as const }, 503);
      }
    });
}
