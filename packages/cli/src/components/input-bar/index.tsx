import type {
  BoxRenderable,
  KeyBinding,
  TextareaRenderable,
} from "@opentui/core";
import { useEffect, useRef } from "react";
import {
  COMMANDS,
  type Command,
  findExactCommand,
  useCommandRunner,
} from "../../commands";
import { Layer, useKeyboardLayer, useTheme } from "../../providers";
import { StatusBar } from "../status-bar";
import { PromptBorderChars } from "../ui/borders";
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

type InputBarProps = {
  onSubmit: (text: string) => void;
  disabled?: boolean;
};

export function InputBar({ onSubmit, disabled = false }: InputBarProps) {
  const textareaRef = useRef<TextareaRenderable>(null);
  const containerRef = useRef<BoxRenderable>(null);
  const { colors } = useTheme();
  const { isTopLayer, setInterruptResponder } = useKeyboardLayer();
  const runCommand = useCommandRunner();
  const menu = useCommandMenu();

  const clearPrompt = () => {
    textareaRef.current?.setText("");
    menu.handleTextChange("");
  };

  // The menu opens upwards; never let it grow past the top of the screen.
  // screenY comes from the last layout, which is current by the time the
  // user has typed "/".
  const menuRows = Math.min(
    MAX_MENU_ROWS,
    containerRef.current?.screenY ?? MAX_MENU_ROWS,
  );

  const executeCommand = (command: Command) => {
    clearPrompt();
    if (command.action) {
      runCommand(command);
    } else {
      textareaRef.current?.insertText(`/${command.name} `);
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

  // ctrl+c on the prompt clears it before falling through to exit.
  const clearPromptRef = useRef(clearPrompt);
  clearPromptRef.current = clearPrompt;
  useEffect(() => {
    setInterruptResponder(Layer.Base, () => {
      const textarea = textareaRef.current;
      if (disabled || !textarea || textarea.plainText.length === 0) {
        return false;
      }
      clearPromptRef.current();
      return true;
    });
    return () => setInterruptResponder(Layer.Base, null);
  }, [disabled, setInterruptResponder]);

  return (
    <box
      ref={containerRef}
      width="100%"
      border={["left"]}
      borderColor={colors.primary}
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
              commands={menu.commands}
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
          onContentChange={() =>
            menu.handleTextChange(textareaRef.current?.plainText ?? "")
          }
          onSubmit={handleSubmit}
        />
        <StatusBar />
      </box>
    </box>
  );
}
