/**
 * In-memory stand-ins for the database, Clerk and Polar, so the real Hono
 * app can be tested without any external service.
 */

export type StoredSession = {
  id: string;
  userId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  messages: unknown;
};

type Where = { id?: string; userId?: string };

const matches = (session: StoredSession, where: Where) =>
  (where.id === undefined || session.id === where.id) &&
  (where.userId === undefined || session.userId === where.userId);

export function createFakeDb() {
  const sessions = new Map<string, StoredSession>();
  let nextId = 1;
  let clock = Date.parse("2026-12-01T09:00:00Z");

  const session = {
    async findUnique({ where }: { where: Where }) {
      return [...sessions.values()].find((s) => matches(s, where)) ?? null;
    },
    async findMany(args: {
      where: Where;
      take?: number;
      cursor?: { id: string };
      skip?: number;
      select?: Record<string, boolean>;
    }) {
      let list = [...sessions.values()]
        .filter((s) => matches(s, args.where))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      if (args.cursor) {
        const index = list.findIndex((s) => s.id === args.cursor?.id);
        list = list.slice(index + (args.skip ?? 0));
      }
      list = list.slice(0, args.take ?? list.length);
      const select = args.select;
      return select
        ? list.map((s) =>
            Object.fromEntries(
              Object.entries(s).filter(([key]) => select[key]),
            ),
          )
        : list;
    },
    async create({ data }: { data: { title: string; userId: string } }) {
      clock += 60_000;
      const created: StoredSession = {
        id: `s${nextId++}`,
        ...data,
        createdAt: new Date(clock),
        updatedAt: new Date(clock),
        messages: [],
      };
      sessions.set(created.id, created);
      return created;
    },
    async update({
      where,
      data,
    }: {
      where: Where;
      data: Partial<StoredSession>;
    }) {
      const found = await session.findUnique({ where });
      if (!found) {
        throw new Error("Record not found");
      }
      Object.assign(found, data, { updatedAt: new Date() });
      return found;
    },
    async updateMany({
      where,
      data,
    }: {
      where: Where;
      data: Partial<StoredSession>;
    }) {
      const found = [...sessions.values()].filter((s) => matches(s, where));
      for (const s of found) {
        Object.assign(s, data);
      }
      return { count: found.length };
    },
    async deleteMany({ where }: { where: Where }) {
      const found = [...sessions.values()].filter((s) => matches(s, where));
      for (const s of found) {
        sessions.delete(s.id);
      }
      return { count: found.length };
    },
  };

  return { db: { session }, sessions };
}

export type UsageEvent = {
  externalCustomerId: string;
  eventId: string;
  credits: number;
};

export function createFakePolar() {
  const state = { balance: 100, events: [] as UsageEvent[] };
  return {
    state,
    module: {
      getAvailableCreditsBalance: async () => state.balance,
      ingestAiUsage: async (event: UsageEvent) => {
        state.events.push(event);
      },
      createCheckoutUrl: async () => "https://polar.test/checkout",
      createCustomerPortalUrl: async () => "https://polar.test/portal",
    },
  };
}

/** Tokens: `Bearer user-<id>` signs in as user `<id>`. */
export const fakeAuth = {
  authenticateOAuthRequest: async (request: Request) => {
    const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
    return token?.startsWith("user-") ? { userId: token } : null;
  },
};
