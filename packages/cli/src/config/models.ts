import {
  DEFAULT_CHAT_MODEL_ID,
  SUPPORTED_CHAT_MODELS,
  type SupportedChatModelId,
  type SupportedProvider,
} from "@nightcode/shared";

export type Model = {
  /** API model id, as the server expects it. */
  id: SupportedChatModelId;
  provider: SupportedProvider;
  /** Short name shown in the status bar and on replies. */
  label: string;
  /** Full name shown in the model picker. */
  name: string;
  description: string;
};

type ModelDetails = Pick<Model, "label" | "name" | "description">;

// Keyed by every supported id, so adding a model to the shared catalog
// without describing it here is a type error.
const DETAILS: Record<SupportedChatModelId, ModelDetails> = {
  "claude-opus-5-5": {
    label: "opus-5-5",
    name: "Claude Opus 5.5",
    description: "Most capable, for complex work",
  },
  "claude-sonnet-5-5": {
    label: "sonnet-5-5",
    name: "Claude Sonnet 5.5",
    description: "Balanced speed and capability",
  },
  "claude-haiku-5-5": {
    label: "haiku-5-5",
    name: "Claude Haiku 5.5",
    description: "Fastest, for quick tasks",
  },
  "gpt-5.4": {
    label: "gpt-5.4",
    name: "GPT-5.4",
    description: "OpenAI's flagship model",
  },
  "gpt-5.4-mini": {
    label: "gpt-5.4-mini",
    name: "GPT-5.4 mini",
    description: "OpenAI, faster and cheaper",
  },
  "gpt-5.4-nano": {
    label: "gpt-5.4-nano",
    name: "GPT-5.4 nano",
    description: "OpenAI, smallest and cheapest",
  },
};

export const MODELS: readonly Model[] = SUPPORTED_CHAT_MODELS.map((model) => ({
  id: model.id,
  provider: model.provider,
  ...DETAILS[model.id],
}));

export function findModel(id: string | undefined): Model | undefined {
  return MODELS.find((model) => model.id === id);
}

export const DEFAULT_MODEL = findModel(DEFAULT_CHAT_MODEL_ID)!;

/** Short label for a model id from the server, or the id itself. */
export function modelLabel(id: string | undefined): string {
  return findModel(id)?.label ?? id ?? "unknown";
}
