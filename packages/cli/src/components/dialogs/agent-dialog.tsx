import { AGENT_MODES, type AgentMode } from "../../config/agents";
import { usePromptConfig, useTheme, useToast } from "../../providers";
import { OptionDialog } from "./option-dialog";

const OPTIONS = AGENT_MODES.map((mode) => ({
  key: mode.id,
  label: mode.label,
  description: mode.description,
  mode,
}));

export function AgentDialog() {
  const { agent, setAgent } = usePromptConfig();
  const { colors } = useTheme();
  const toast = useToast();

  return (
    <OptionDialog
      options={OPTIONS}
      currentKey={agent.id}
      placeholder="Search agents"
      onSelect={({ mode }: { mode: AgentMode }) => {
        setAgent(mode);
        toast.show({ message: `Switched to ${mode.label} mode` });
      }}
      renderAccessory={({ mode }) => (
        <text selectable={false} fg={colors[mode.colorKey]}>
          ●
        </text>
      )}
    />
  );
}
