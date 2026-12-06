export type Model = {
  /** API model id. */
  id: string;
  /** Short name shown in the status bar. */
  label: string;
  /** Full name shown in the model picker. */
  name: string;
  description: string;
};

export const MODELS: readonly Model[] = [
  {
    id: "claude-opus-5-5",
    label: "opus-5-5",
    name: "Claude Opus 5.5",
    description: "Most capable, for complex work",
  },
  {
    id: "claude-sonnet-5-5",
    label: "sonnet-5-5",
    name: "Claude Sonnet 5.5",
    description: "Balanced speed and capability",
  },
  {
    id: "claude-haiku-5-5",
    label: "haiku-5-5",
    name: "Claude Haiku 5.5",
    description: "Fastest, for quick tasks",
  },
];

export const DEFAULT_MODEL = MODELS[0]!;

export function findModel(id: string | undefined): Model | undefined {
  return MODELS.find((model) => model.id === id);
}
