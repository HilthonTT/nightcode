import { Hono } from "hono";

/**
 * Where the CLI's one-shot callback server listens. An IP literal, not
 * "localhost": browsers may resolve that to ::1 while the CLI listens on
 * IPv4, and the sign-in would never arrive.
 */
const CLI_CALLBACK_HOST = "127.0.0.1";

/** The CLI's callback port from the OAuth state, or null if it is unusable. */
function portFromState(state: string): number | null {
  try {
    const [encoded] = state.split(".");
    if (!encoded) {
      return null;
    }
    const payload: unknown = JSON.parse(
      Buffer.from(encoded, "base64url").toString(),
    );
    const port =
      typeof payload === "object" && payload !== null && "port" in payload
        ? payload.port
        : undefined;
    // Only ever redirect to an unprivileged port on this machine.
    return typeof port === "number" &&
      Number.isInteger(port) &&
      port >= 1024 &&
      port <= 65535
      ? port
      : null;
  } catch {
    return null;
  }
}

/**
 * OAuth redirect target. Clerk sends the browser here; we forward the code
 * (or the error) to the CLI's local callback server, which checks the state
 * nonce and exchanges the code itself.
 */
const app = new Hono().get("/callback", (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const error = c.req.query("error");
  const errorDescription = c.req.query("error_description");

  const port = state ? portFromState(state) : null;

  if (!state || port === null) {
    return c.text(
      error
        ? `Sign-in failed: ${errorDescription ?? error}`
        : "Invalid authentication state",
      400,
    );
  }

  const redirect = new URL(`http://${CLI_CALLBACK_HOST}:${port}/callback`);
  redirect.searchParams.set("state", state);
  if (error) {
    // Tell the CLI right away instead of letting it wait for the timeout.
    redirect.searchParams.set("error", error);
    if (errorDescription) {
      redirect.searchParams.set("error_description", errorDescription);
    }
  } else if (code) {
    redirect.searchParams.set("code", code);
  } else {
    return c.text("Missing authorization code", 400);
  }

  return c.redirect(redirect.toString());
});

export default app;
