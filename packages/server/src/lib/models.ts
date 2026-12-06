import { anthropic } from "@ai-sdk/anthropic";
import { openai } from "@ai-sdk/openai";
import type { ProviderOptions } from "@ai-sdk/provider-utils";
import {
  type Effort,
  findSupportedChatModel,
  resolveEffort,
  type SupportedChatModel,
  type SupportedChatModelId,
  type SupportedProvider,
} from "@nightcode/shared";
import type { LanguageModel } from "ai";

type AnthropicModelId = Extract<
  SupportedChatModel,
  { provider: "anthropic" }
>["id"];
type OpenAIModelId = Extract<SupportedChatModel, { provider: "openai" }>["id"];

export type ResolvedModel = {
  model: LanguageModel;
  provider: SupportedProvider;
  modelId: SupportedChatModelId;
  /** The effort actually sent, if the model takes one. */
  effort?: Effort;
  providerOptions?: ProviderOptions;
};

// Claude 5.5 models always think adaptively and reject a fixed
// `budgetTokens` (400). Effort (see resolveEffort) controls depth;
// "summarized" makes the reasoning text visible so the CLI can show it.
function anthropicOptions(effort: Effort | undefined): ProviderOptions {
  return {
    anthropic: {
      thinking: { type: "adaptive", display: "summarized" },
      ...(effort ? { effort } : {}),
    },
  };
}

function openAIOptions(
  modelId: OpenAIModelId,
  effort: Effort | undefined,
): ProviderOptions {
  return {
    openai: {
      ...(effort ? { reasoningEffort: effort } : {}),
      ...(modelId === "gpt-5.4" ? { reasoningSummary: "detailed" } : {}),
    },
  };
}

function assertUnsupportedProvider(provider: never): never {
  throw new Error(`Unsupported provider: ${provider}`);
}

function resolveAnthropicModel(
  modelId: AnthropicModelId,
  effort: Effort | undefined,
): ResolvedModel {
  return {
    model: anthropic(modelId),
    provider: "anthropic",
    modelId,
    effort,
    providerOptions: anthropicOptions(effort),
  };
}

function resolveOpenAIModel(
  modelId: OpenAIModelId,
  effort: Effort | undefined,
): ResolvedModel {
  return {
    model: openai(modelId),
    provider: "openai",
    modelId,
    effort,
    providerOptions: openAIOptions(modelId, effort),
  };
}

function resolveSupportedChatModel(
  model: SupportedChatModel,
  requestedEffort: Effort | undefined,
): ResolvedModel {
  const provider = model.provider;
  const effort = resolveEffort(model.id, requestedEffort);

  switch (provider) {
    case "anthropic":
      return resolveAnthropicModel(model.id, effort);
    case "openai":
      return resolveOpenAIModel(model.id, effort);
    default:
      return assertUnsupportedProvider(provider);
  }
}

export function isSupportedChatModel(
  modelId: string,
): modelId is SupportedChatModelId {
  return findSupportedChatModel(modelId) !== undefined;
}

export function resolveChatModel(
  modelId: string,
  options: { effort?: Effort } = {},
): ResolvedModel {
  const model = findSupportedChatModel(modelId);
  if (!model) {
    throw new Error(`Unsupported model: ${modelId}`);
  }
  return resolveSupportedChatModel(model, options.effort);
}
