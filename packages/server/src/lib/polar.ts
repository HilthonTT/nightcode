import { Polar } from "@polar-sh/sdk";
import { getEnv } from "../env";
import { logger } from "./logger";

let polarClient: Polar | undefined;

function getPolar() {
  const env = getEnv();
  polarClient ??= new Polar({
    accessToken: env.POLAR_ACCESS_TOKEN,
    server: env.POLAR_SERVER,
  });
  return polarClient;
}

const INGEST_ATTEMPTS = 3;

function hasStatusCode(error: unknown): error is { statusCode: number } {
  return (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
  );
}

type CreateCheckoutUrlParams = {
  customerExternalId: string;
  requestUrl: string;
};

export async function createCheckoutUrl({
  customerExternalId,
  requestUrl,
}: CreateCheckoutUrlParams) {
  const result = await getPolar().checkouts.create({
    products: [getEnv().POLAR_PRODUCT_ID],
    successUrl: new URL("/billing/success", requestUrl).toString(),
    externalCustomerId: customerExternalId,
    metadata: { source: "nightcode-cli" },
  });

  return result.url;
}

export async function createCustomerPortalUrl({
  customerExternalId,
  requestUrl,
}: CreateCheckoutUrlParams) {
  const result = await getPolar().customerSessions.create({
    externalCustomerId: customerExternalId,
    returnUrl: new URL("/billing/success", requestUrl).toString(),
  });

  return result.customerPortalUrl;
}

export async function getAvailableCreditsBalance(customerExternalId: string) {
  try {
    const customerState = await getPolar().customers.getStateExternal({
      externalId: customerExternalId,
    });

    const matchingMeters = customerState.activeMeters.filter(
      (meter) => meter.meterId === getEnv().POLAR_CREDITS_METER_ID,
    );

    if (matchingMeters.length > 1) {
      throw new Error("Expected exactly one matching Polar credits meter");
    }

    const creditsMeter = matchingMeters[0];
    return creditsMeter?.balance ?? 0;
  } catch (error) {
    if (hasStatusCode(error) && error.statusCode === 404) {
      return 0;
    }

    throw error;
  }
}

type IngestAiUsageParams = {
  externalCustomerId: string;
  eventId: string;
  credits: number;
};

export async function ingestAiUsage({
  externalCustomerId,
  eventId,
  credits,
}: IngestAiUsageParams) {
  if (credits <= 0) {
    return;
  }

  // The event id makes retries safe: Polar ignores an id it already has.
  for (let attempt = 1; ; attempt++) {
    try {
      await getPolar().events.ingest({
        events: [
          {
            name: "nightcode_usage",
            externalId: eventId,
            externalCustomerId,
            metadata: { credits },
          },
        ],
      });
      return;
    } catch (error) {
      if (attempt >= INGEST_ATTEMPTS) {
        throw error;
      }
      logger.warn("Retrying Polar usage ingest", { eventId, attempt, error });
      await Bun.sleep(250 * 2 ** attempt);
    }
  }
}
