import * as Sentry from "@sentry/hono/bun";

type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const json = process.env.NODE_ENV === "production";

function serialize(fields: Fields) {
  const out: Fields = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] =
      value instanceof Error
        ? { name: value.name, message: value.message, stack: value.stack }
        : value;
  }
  return out;
}

function write(level: Level, message: string, fields: Fields = {}) {
  if (level === "debug" && json) {
    return;
  }
  const data = serialize(fields);
  const line = json
    ? JSON.stringify({
        time: new Date().toISOString(),
        level,
        message,
        ...data,
      })
    : `${level.toUpperCase().padEnd(5)} ${message}${
        Object.keys(data).length ? ` ${JSON.stringify(data)}` : ""
      }`;
  (level === "error" || level === "warn" ? console.error : console.log)(line);

  // Sentry is a no-op when it was not initialised.
  if (level !== "debug") {
    Sentry.logger[level](message, data as Record<string, string>);
  }
}

/** Structured logs: JSON lines in production, readable lines in development. */
export const logger = {
  debug: (message: string, fields?: Fields) => write("debug", message, fields),
  info: (message: string, fields?: Fields) => write("info", message, fields),
  warn: (message: string, fields?: Fields) => write("warn", message, fields),
  error: (message: string, fields?: Fields) => write("error", message, fields),
};
