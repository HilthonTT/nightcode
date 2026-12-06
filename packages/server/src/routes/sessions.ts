import { zValidator } from "@hono/zod-validator";
import { db } from "@nightcode/database/client";
import { Hono } from "hono";
import { z } from "zod";
import { logger } from "../lib/logger";
import { invalidBody } from "../lib/validation";
import type { AuthenticatedEnv } from "../middleware/require-auth";
import { requireCreditsBalance } from "../middleware/require-credits-balance";

export const MAX_TITLE_LENGTH = 200;

// Long first prompts make long titles: shorten instead of rejecting.
const titleSchema = z
  .string()
  .trim()
  .min(1, "Title is required")
  .transform((title) =>
    title.length > MAX_TITLE_LENGTH
      ? `${title.slice(0, MAX_TITLE_LENGTH - 1)}…`
      : title,
  );

const createSessionSchema = z.object({ title: titleSchema });
const updateSessionSchema = z.object({ title: titleSchema });

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  /** id of the last session of the previous page */
  cursor: z.string().max(200).optional(),
});

const idParam = z.object({ id: z.string().min(1).max(200) });

const summarySelect = { id: true, title: true, createdAt: true } as const;

const app = new Hono<AuthenticatedEnv>()
  .get("/", zValidator("query", listQuerySchema, invalidBody), async (c) => {
    const userId = c.get("userId");
    const { limit, cursor } = c.req.valid("query");

    const sessions = await db.session.findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: summarySelect,
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    return c.json(sessions);
  })
  .get("/:id", zValidator("param", idParam, invalidBody), async (c) => {
    const { id } = c.req.valid("param");
    const userId = c.get("userId");

    const session = await db.session.findUnique({ where: { id, userId } });

    if (!session) {
      return c.json({ error: "Session not found" }, 404);
    }
    return c.json(session);
  })
  .post(
    "/",
    requireCreditsBalance,
    zValidator("json", createSessionSchema, invalidBody),
    async (c) => {
      const data = c.req.valid("json");
      const userId = c.get("userId");

      const session = await db.session.create({ data: { ...data, userId } });

      logger.info("Created session", { sessionId: session.id });
      return c.json(session, 201);
    },
  )
  .patch(
    "/:id",
    zValidator("param", idParam, invalidBody),
    zValidator("json", updateSessionSchema, invalidBody),
    async (c) => {
      const { id } = c.req.valid("param");
      const userId = c.get("userId");
      const { count } = await db.session.updateMany({
        where: { id, userId },
        data: c.req.valid("json"),
      });
      if (count === 0) {
        return c.json({ error: "Session not found" }, 404);
      }
      return c.json({ ok: true as const });
    },
  )
  .delete("/:id", zValidator("param", idParam, invalidBody), async (c) => {
    const { id } = c.req.valid("param");
    const userId = c.get("userId");
    const { count } = await db.session.deleteMany({ where: { id, userId } });
    if (count === 0) {
      return c.json({ error: "Session not found" }, 404);
    }
    logger.info("Deleted session", { sessionId: id });
    return c.json({ ok: true as const });
  });

export default app;
