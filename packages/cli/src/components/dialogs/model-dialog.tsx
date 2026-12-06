import { MODELS } from "../../config/models";
import { usePromptConfig, useToast } from "../../providers";
import { OptionDialog } from "./option-dialog";

const OPTIONS = MODELS.map((model) => ({
  key: model.id,
  label: model.name,
  description: model.description,
  model,
}));

export function ModelDialog() {
  const { model, setModel } = usePromptConfig();
  const toast = useToast();

  return (
    <OptionDialog
      options={OPTIONS}
      currentKey={model.id}
      placeholder="Search models"
      onSelect={(option) => {
        setModel(option.model);
        toast.show({ message: `Using ${option.model.name}` });
      }}
    />
  );
}
