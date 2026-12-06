import { type Effort, findSupportedChatModel } from "@nightcode/shared";
import { usePromptConfig, useToast } from "../../providers";
import { OptionDialog } from "./option-dialog";

const DESCRIPTIONS: Record<Effort, string> = {
  low: "Fastest and cheapest; for simple, well-defined tasks",
  medium: "Balanced speed and depth",
  high: "Thinks harder; good for most coding work",
  xhigh: "Deeper reasoning for hard problems",
  max: "Most thorough; slowest and most expensive",
};

const DEFAULT_KEY = "default";

/** Pick how hard the model thinks; only levels the model accepts are shown. */
export function EffortDialog() {
  const { model, effort, setEffort } = usePromptConfig();
  const toast = useToast();
  const catalog = findSupportedChatModel(model.id);
  const levels: readonly Effort[] = catalog?.efforts ?? [];
  const fallback =
    catalog && "defaultEffort" in catalog ? catalog.defaultEffort : undefined;

  const options = [
    {
      key: DEFAULT_KEY,
      label: fallback ? `Default (${fallback})` : "Default",
      description: `What nightcode uses for ${model.label}`,
      effort: undefined,
    },
    ...levels.map((level) => ({
      key: level,
      label: level,
      description: DESCRIPTIONS[level],
      effort: level as Effort | undefined,
    })),
  ];

  return (
    <OptionDialog
      options={options}
      currentKey={effort && levels.includes(effort) ? effort : DEFAULT_KEY}
      placeholder="Search effort levels"
      onSelect={(option) => {
        setEffort(option.effort);
        toast.show({
          message: option.effort
            ? `Effort set to ${option.effort}`
            : "Using the model's default effort",
        });
      }}
    />
  );
}
