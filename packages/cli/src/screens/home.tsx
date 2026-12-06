import { useNavigate } from "react-router";
import { Header } from "../components/header";
import { InputBar } from "../components/input-bar";
import { useApp, usePromptConfig, useTheme } from "../providers";
import { THEMES } from "../theme";
import type { NewSessionState } from "./new-session";

/** Empty start screen: logo, the prompt, and a tip. */
export function Home() {
  const navigate = useNavigate();
  const { agent, model } = usePromptConfig();
  const { onPrompt } = useApp();

  const handleSubmit = (text: string) => {
    onPrompt(text);
    const state: NewSessionState = {
      message: text,
      mode: agent.id,
      model: model.id,
    };
    navigate("/sessions/new", { state });
  };

  return (
    <box flexDirection="column" width="100%" height="100%">
      <box
        flexGrow={1}
        flexShrink={1}
        justifyContent="flex-end"
        alignItems="center"
        paddingBottom={2}
      >
        <Header />
      </box>
      <box width="100%" paddingX={2} flexShrink={0}>
        <InputBar onSubmit={handleSubmit} />
      </box>
      <box flexGrow={1} flexShrink={1} alignItems="center" paddingTop={2}>
        <Tip />
      </box>
    </box>
  );
}

function Tip() {
  const { colors } = useTheme();
  return (
    <text selectable={false} fg={colors.textMuted}>
      <span fg={colors.planMode}>Tip</span> Pick one of {THEMES.length} color
      themes with <span fg={colors.text}>/theme</span>
    </text>
  );
}
