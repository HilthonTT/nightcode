import type { Context, Env } from "hono";

type ValidationResult =
  | { success: true }
  | {
      success: false;
      error: {
        issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>;
      };
    };

/** zValidator hook: a 400 that says which fields are wrong. */
export function invalidBody(
  result: ValidationResult,
  c: Context<Env, string, object>,
) {
  if (!result.success) {
    return c.json(
      {
        error: "Invalid request",
        issues: result.error.issues.map((issue) => ({
          path: issue.path.map(String).join("."),
          message: issue.message,
        })),
      },
      400,
    );
  }
}
