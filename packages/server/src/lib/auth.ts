import { type ClerkClient, createClerkClient } from "@clerk/backend";
import { getEnv } from "../env";

let clerkClient: ClerkClient | undefined;

function getClerkClient() {
  const env = getEnv();
  clerkClient ??= createClerkClient({
    secretKey: env.CLERK_SECRET_KEY,
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
  });
  return clerkClient;
}

export async function authenticateOAuthRequest(request: Request) {
  const requestState = await getClerkClient().authenticateRequest(request, {
    acceptsToken: "oauth_token",
  });

  if (!requestState.isAuthenticated) {
    return null;
  }

  const auth = requestState.toAuth();
  if (auth.tokenType !== "oauth_token" || !auth.userId) {
    return null;
  }

  return { userId: auth.userId };
}
