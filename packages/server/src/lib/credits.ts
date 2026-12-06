import {
  findSupportedChatModel,
  type ModelPricing,
  SUPPORTED_CHAT_MODELS,
} from "@nightcode/shared";
import type { LanguageModelUsage } from "ai";

type CalculateCreditsForUsageParams = {
  provider: string;
  model: string;
  usage: LanguageModelUsage;
};

type BillableUsage = {
  credits: number;
};

type TokenCounts = {
  /** All input tokens, cached or not. */
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
};

const TOKENS_PER_MILLION = 1_000_000;
// Nightcode charges in internal credits instead of exposing provider pricing.
// We currently peg 1 credit to $0.01 so credits stay easy to reason about
// like cents, while still being granular enough for small AI usage. Change
// this constant if product wants a finer unit like 0.001 or a coarser one.
const USD_PER_CREDIT = 0.01;

function getTokenCounts(usage: LanguageModelUsage): TokenCounts {
  const inputTokens = usage.inputTokens;
  const outputTokens = usage.outputTokens;

  if (
    inputTokens == null ||
    outputTokens == null ||
    !Number.isFinite(inputTokens) ||
    !Number.isFinite(outputTokens) ||
    !Number.isInteger(inputTokens) ||
    !Number.isInteger(outputTokens) ||
    inputTokens < 0 ||
    outputTokens < 0
  ) {
    throw new Error("Credit conversion requires input and output token counts");
  }

  const count = (value: number | undefined) =>
    value != null && Number.isFinite(value) && value > 0 ? value : 0;
  const cacheReadTokens = count(usage.inputTokenDetails?.cacheReadTokens);
  const cacheWriteTokens = count(usage.inputTokenDetails?.cacheWriteTokens);

  return {
    inputTokens,
    outputTokens,
    // Never count more cached tokens than input tokens.
    cacheReadTokens: Math.min(cacheReadTokens, inputTokens),
    cacheWriteTokens: Math.min(
      cacheWriteTokens,
      inputTokens - Math.min(cacheReadTokens, inputTokens),
    ),
  };
}

function getModelPricing(provider: string, model: string): ModelPricing {
  const supportedModel = findSupportedChatModel(model);

  if (!supportedModel || supportedModel.provider !== provider) {
    if (
      !SUPPORTED_CHAT_MODELS.some(
        (supportedModel) => supportedModel.provider === provider,
      )
    ) {
      throw new Error(`Unsupported billing provider: ${provider}`);
    }

    throw new Error(`Unsupported billing model: ${model}`);
  }

  return supportedModel.pricing;
}

export function estimateCostUsd(
  { inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens }: TokenCounts,
  pricing: ModelPricing,
) {
  // A long prompt moves the whole request to the long-context prices.
  const long =
    pricing.longContext && inputTokens > pricing.longContext.thresholdTokens
      ? pricing.longContext
      : undefined;
  const inputPrice =
    long?.inputUsdPerMillionTokens ?? pricing.inputUsdPerMillionTokens;
  const outputPrice =
    long?.outputUsdPerMillionTokens ?? pricing.outputUsdPerMillionTokens;
  const scale = inputPrice / pricing.inputUsdPerMillionTokens;
  const uncachedTokens = inputTokens - cacheReadTokens - cacheWriteTokens;

  return (
    (uncachedTokens * inputPrice +
      cacheReadTokens * pricing.cacheReadUsdPerMillionTokens * scale +
      cacheWriteTokens * pricing.cacheWriteUsdPerMillionTokens * scale +
      outputTokens * outputPrice) /
    TOKENS_PER_MILLION
  );
}

function convertUsdToCredits(estimatedCostUsd: number) {
  if (estimatedCostUsd <= 0) {
    return 0;
  }

  // If a request costs any non-zero amount, charge at least 1 credit, then
  // round up so partial credits always become a whole credit.
  return Math.max(1, Math.ceil(estimatedCostUsd / USD_PER_CREDIT));
}

export function calculateCreditsForUsage({
  provider,
  model,
  usage,
}: CalculateCreditsForUsageParams): BillableUsage {
  const tokenCounts = getTokenCounts(usage);
  const pricing = getModelPricing(provider, model);
  const estimatedCostUsd = estimateCostUsd(tokenCounts, pricing);
  const credits = convertUsdToCredits(estimatedCostUsd);

  return {
    credits,
  };
}
