import type {
  BoxRenderable,
  KeyBinding,
  TextareaRenderable,
} from "@opentui/core";
import { useEffect, useRef, useState } from "react";
import {
  COMMANDS,
  type Command,
  findExactCommand,
  useCommandRunner,
} from "../../commands";
import {
  Layer,
  useKeyboardLayer,
  useLayerKeys,
  useSession,
  useTheme,
} from "../../providers";
import { StatusBar } from "../status-bar";
import { PromptBorderChars } from "../ui/borders";
import { type KeyHint, KeyHints } from "../ui/key-hints";
import { CommandMenu } from "./command-menu";
import { useCommandMenu } from "./use-command-menu";

const PROMPT_KEY_BINDINGS: KeyBinding[] = [
  { name: "return", action: "submit" },
  { name: "enter", action: "submit" },
  { name: "return", shift: true, action: "newline" },
  { name: "enter", shift: true, action: "newline" },
];

const PLACEHOLDER = `Ask anything... "Fix a bug in the database"`;
const MAX_MENU_ROWS = 8;
/** How long a first ctrl+c on an empty prompt waits for the second one. */
export const EXIT_CONFIRM_MS = 2000;

const PROMPT_HINTS: readonly KeyHint[] = [
  { keys: "enter", label: "send" },
  { keys: "shift+enter", label: "new line" },
  { keys: "tab", label: "switch mode" },
  { keys: "/", label: "commands" },
];

const MENU_HINTS: readonly KeyHint[] = [
  { keys: "↑↓", label: "select" },
  { keys: "tab", label: "complete" },
  { keys: "enter", label: "run" },
  { keys: "esc", label: "close" },
];

type InputBarProps = {
  onSubmit: (text: string) => void;
  disabled?: boolean;
};

export function InputBar({ onSubmit, disabled = false }: InputBarProps) {
  const textareaRef = useRef<TextareaRenderable>(null);
  const containerRef = useRef<BoxRenderable>(null);
  const { colors } = useTheme();
  const { agent, cycleAgent } = useSession();
  const { isTopLayer, setInterruptResponder } = useKeyboardLayer();
  const runCommand = useCommandRunner();
  const menu = useCommandMenu();
  const exitConfirm = useExitConfirm();
  const accent = colors[agent.colorKey];

  const setPrompt = (text: string) => {
    const textarea = textareaRef.current;
    textarea?.setText("");
    // insertText leaves the cursor after the text.
    if (text) {
      textarea?.insertText(text);
    }
    menu.handleTextChange(text);
  };
  const clearPrompt = () => setPrompt("");

  // The menu opens upwards; never let it grow past the top of the screen.
  // screenY comes from the last layout, which is current by the time the
  // user has typed "/".
  const menuRows = Math.min(
    MAX_MENU_ROWS,
    containerRef.current?.screenY ?? MAX_MENU_ROWS,
  );

  const executeCommand = (command: Command) => {
    if (command.action) {
      clearPrompt();
      runCommand(command);
    } else {
      setPrompt(`/${command.name} `);
    }
  };

  const handleSubmit = () => {
    if (disabled) {
      return;
    }
    if (menu.isOpen) {
      if (menu.selectedCommand) {
        executeCommand(menu.selectedCommand);
      }
      return;
    }

    const value = textareaRef.current?.plainText.trim() ?? "";
    if (value.length === 0) {
      return;
    }

    // A fully typed command (e.g. "/theme " after the menu closed) still runs.
    const command = findExactCommand(COMMANDS, value);
    if (command?.action) {
      executeCommand(command);
      return;
    }

    onSubmit(value);
    clearPrompt();
  };

  // Tab on the prompt switches agent mode; in the menu it completes.
  useLayerKeys(Layer.Base, (key) => {
    if (key.name !== "tab" || key.shift || disabled) {
      return false;
    }
    cycleAgent();
    return true;
  });
  useLayerKeys(Layer.Command, (key) => {
    if (key.name !== "tab" || !menu.selectedCommand) {
      return false;
    }
    const { name, action } = menu.selectedCommand;
    // Keep the menu open on "/name" so Enter runs it; argument-taking
    // commands get a trailing space to start typing arguments.
    setPrompt(action ? `/${name}` : `/${name} `);
    return true;
  });

  // ctrl+c clears a non-empty prompt; on an empty one the first press arms
  // exit and only a second press within EXIT_CONFIRM_MS falls through.
  const latest = useRef({ clearPrompt, exitConfirm });
  latest.current = { clearPrompt, exitConfirm };
  useEffect(() => {
    setInterruptResponder(Layer.Base, () => {
      const { clearPrompt, exitConfirm } = latest.current;
      const textarea = textareaRef.current;
      if (textarea && textarea.plainText.length > 0 && !disabled) {
        clearPrompt();
        return true;
      }
      if (exitConfirm.armed) {
        return false;
      }
      exitConfirm.arm();
      return true;
    });
    return () => setInterruptResponder(Layer.Base, null);
  }, [disabled, setInterruptResponder]);

  return (
    <box flexDirection="column" width="100%" gap={1}>
      <box
        ref={containerRef}
        width="100%"
        border={["left"]}
        borderColor={accent}
        customBorderChars={PromptBorderChars}
      >
        <box
          position="relative"
          justifyContent="center"
          paddingX={2}
          paddingY={1}
          backgroundColor={colors.surface}
          width="100%"
          gap={1}
        >
          {menu.isOpen && (
            <box
              position="absolute"
              bottom="100%"
              left={0}
              width="100%"
              backgroundColor={colors.surface}
              zIndex={10}
            >
              <CommandMenu
                matches={menu.matches}
                selection={menu.selection}
                onExecute={executeCommand}
                maxVisibleItems={menuRows}
              />
            </box>
          )}
          <textarea
            ref={textareaRef}
            focused={
              !disabled && (isTopLayer(Layer.Base) || isTopLayer(Layer.Command))
            }
            keyBindings={PROMPT_KEY_BINDINGS}
            placeholder={PLACEHOLDER}
            textColor={colors.text}
            focusedTextColor={colors.text}
            cursorColor={accent}
            onContentChange={() =>
              menu.handleTextChange(textareaRef.current?.plainText ?? "")
            }
            onSubmit={handleSubmit}
          />
          <StatusBar />
        </box>
      </box>
      <box paddingLeft={2} height={1}>
        {exitConfirm.armed ? (
          <text selectable={false} fg={colors.error}>
            Press ctrl+c again to exit
          </text>
        ) : (
          <KeyHints hints={menu.isOpen ? MENU_HINTS : PROMPT_HINTS} />
        )}
      </box>
    </box>
  );
}

/** Two-step exit: `arm()` opens a short window in which exit is allowed. */
function useExitConfirm() {
  const [armed, setArmed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
      }
    },
    [],
  );

  const arm = () => {
    setArmed(true);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(() => setArmed(false), EXIT_CONFIRM_MS);
    timer.current.unref?.();
  };

  return { armed, arm };
}
