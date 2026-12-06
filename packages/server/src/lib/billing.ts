import type { LanguageModelUsage } from "ai";
import { calculateCreditsForUsage } from "./credits";
import { logger } from "./logger";
import type { ResolvedModel } from "./models";
import { ingestAiUsage } from "./polar";

/** Credits for one model call, or undefined if the usage can't be priced. */
export function creditsFor(model: ResolvedModel, usage: LanguageModelUsage) {
  try {
    return calculateCreditsForUsage({
      provider: model.provider,
      model: model.modelId,
      usage,
    }).credits;
  } catch (error) {
    logger.error("Could not price model usage", {
      error,
      model: model.modelId,
    });
    return undefined;
  }
}

/**
 * Reports one model call's usage to Polar. Never throws: a billing outage
 * must not fail the user's request, but it is logged loudly.
 */
export async function billUsage(params: {
  userId: string;
  model: ResolvedModel;
  usage: LanguageModelUsage;
  /** Unique per model call; Polar drops repeats of the same id. */
  eventId: string;
}) {
  const credits = creditsFor(params.model, params.usage);
  if (credits === undefined) {
    return;
  }
  try {
    await ingestAiUsage({
      externalCustomerId: params.userId,
      eventId: params.eventId,
      credits,
    });
  } catch (error) {
    logger.error("Failed to report usage to Polar", {
      error,
      eventId: params.eventId,
      userId: params.userId,
      credits,
    });
  }
}
