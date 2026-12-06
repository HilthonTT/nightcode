import { z } from "zod";

/** How hard the model thinks; more effort costs more tokens and time. */
export const EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const;
export const effortSchema = z.enum(EFFORTS);
export type Effort = (typeof EFFORTS)[number];

export type ModelPricing = {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  /** Input read from the prompt cache. */
  cacheReadUsdPerMillionTokens: number;
  /** Input written to the prompt cache (5-minute TTL). */
  cacheWriteUsdPerMillionTokens: number;
  /** Higher prices for the whole request once its prompt passes a size. */
  longContext?: {
    thresholdTokens: number;
    inputUsdPerMillionTokens: number;
    outputUsdPerMillionTokens: number;
  };
};

export type SupportedProvider = "anthropic" | "openai";

type SupportedChatModelDefinition = {
  id: string;
  provider: SupportedProvider;
  pricing: ModelPricing;
  /** Prompt plus output, in tokens. */
  contextWindow: number;
  /** Effort levels the model accepts, lowest first. */
  efforts: readonly Effort[];
  /** What nightcode sends when the user has not picked an effort. */
  defaultEffort?: Effort;
};

const ALL_EFFORTS = EFFORTS;
const OPENAI_EFFORTS = ["low", "medium", "high"] as const;

// Anthropic: cache reads 0.05x input on Opus/Sonnet 5.5, 0.1x elsewhere;
// 5-minute cache writes 1.25x. OpenAI caches automatically: reads at about
// 0.1x, writes at the normal input price.
export const SUPPORTED_CHAT_MODELS = [
  {
    id: "claude-opus-5-5",
    provider: "anthropic",
    pricing: {
      inputUsdPerMillionTokens: 4,
      outputUsdPerMillionTokens: 20,
      cacheReadUsdPerMillionTokens: 0.2,
      cacheWriteUsdPerMillionTokens: 5,
    },
    contextWindow: 1_000_000,
    efforts: ALL_EFFORTS,
    // The API defaults to medium; coding agents do better with more.
    defaultEffort: "high",
  },
  {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    pricing: {
      inputUsdPerMillionTokens: 2,
      outputUsdPerMillionTokens: 10,
      cacheReadUsdPerMillionTokens: 0.1,
      cacheWriteUsdPerMillionTokens: 2.5,
    },
    contextWindow: 1_000_000,
    efforts: ALL_EFFORTS,
    defaultEffort: "medium",
  },
  {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    pricing: {
      inputUsdPerMillionTokens: 0.1,
      outputUsdPerMillionTokens: 0.5,
      cacheReadUsdPerMillionTokens: 0.01,
      cacheWriteUsdPerMillionTokens: 0.125,
      longContext: {
        thresholdTokens: 100_000,
        inputUsdPerMillionTokens: 0.5,
        outputUsdPerMillionTokens: 2.5,
      },
    },
    contextWindow: 1_000_000,
    efforts: ALL_EFFORTS,
  },
  {
    id: "gpt-5.4",
    provider: "openai",
    pricing: {
      inputUsdPerMillionTokens: 2.5,
      outputUsdPerMillionTokens: 15,
      cacheReadUsdPerMillionTokens: 0.25,
      cacheWriteUsdPerMillionTokens: 2.5,
    },
    contextWindow: 400_000,
    efforts: OPENAI_EFFORTS,
  },
  {
    id: "gpt-5.4-mini",
    provider: "openai",
    pricing: {
      inputUsdPerMillionTokens: 0.75,
      outputUsdPerMillionTokens: 4.5,
      cacheReadUsdPerMillionTokens: 0.075,
      cacheWriteUsdPerMillionTokens: 0.75,
    },
    contextWindow: 400_000,
    efforts: OPENAI_EFFORTS,
  },
  {
    id: "gpt-5.4-nano",
    provider: "openai",
    pricing: {
      inputUsdPerMillionTokens: 0.2,
      outputUsdPerMillionTokens: 1.25,
      cacheReadUsdPerMillionTokens: 0.02,
      cacheWriteUsdPerMillionTokens: 0.2,
    },
    contextWindow: 400_000,
    efforts: OPENAI_EFFORTS,
  },
] as const satisfies readonly SupportedChatModelDefinition[];

export type SupportedChatModel = (typeof SUPPORTED_CHAT_MODELS)[number];

export type SupportedChatModelId = SupportedChatModel["id"];

export function findSupportedChatModel(modelId: string) {
  return SUPPORTED_CHAT_MODELS.find((model) => model.id === modelId);
}

export const DEFAULT_CHAT_MODEL_ID: SupportedChatModelId = "claude-opus-5-5";

/** The effort to send: the user's pick if the model accepts it, else its default. */
export function resolveEffort(
  modelId: string,
  requested: Effort | undefined,
): Effort | undefined {
  const model: SupportedChatModelDefinition | undefined =
    findSupportedChatModel(modelId);
  if (!model) {
    return undefined;
  }
  if (requested && model.efforts.includes(requested)) {
    return requested;
  }
  return model.defaultEffort;
}
