import { getEnv } from "./env";
import { logger } from "./lib/logger";

// Fail fast, with every problem listed, before anything connects.
const env = getEnv();

const { db } = await import("@nightcode/database/client");
const { createApp } = await import("./app");

let shuttingDown = false;
let openRequests = 0;

const app = createApp({
  checks: {
    database: () => db.$queryRaw`SELECT 1`,
    isShuttingDown: () => shuttingDown,
  },
});

const server = Bun.serve({
  port: env.PORT,
  // Replies stream for minutes while the agent works; Bun's maximum.
  idleTimeout: 255,
  async fetch(request, server) {
    openRequests++;
    try {
      return await app.fetch(request, { ip: server.requestIP(request) });
    } finally {
      openRequests--;
    }
  },
});

logger.info("Server listening", { port: server.port, env: env.NODE_ENV });

async function shutdown(signal: string) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  logger.info("Shutting down", { signal, openRequests });

  // Stop taking new connections; let open requests (streams) finish.
  void server.stop();
  const deadline = Date.now() + env.SHUTDOWN_TIMEOUT_MS;
  while (openRequests > 0 && Date.now() < deadline) {
    await Bun.sleep(100);
  }
  if (openRequests > 0) {
    logger.warn("Closing with requests still open", { openRequests });
  }
  await server.stop(true);
  await db.$disconnect().catch(() => {});
  logger.info("Stopped");
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (error) => {
  logger.error("Unhandled promise rejection", { error });
});
