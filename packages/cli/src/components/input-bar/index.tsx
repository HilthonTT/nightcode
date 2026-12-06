import type { KeyBinding, TextareaRenderable } from "@opentui/core";
import { useEffect, useRef, useState } from "react";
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

type InputBarProps = {
  onSubmit: (text: string) => void;
  disabled?: boolean;
};

export function InputBar({ onSubmit, disabled = false }: InputBarProps) {
  const textareaRef = useRef<TextareaRenderable>(null);
  const [text, setText] = useState("");
  const { colors } = useTheme();
  const { isTopLayer, setResponder } = useKeyboardLayer();
  const runCommand = useCommandRunner();
  const menu = useCommandMenu(text);

  const clearPrompt = () => {
    textareaRef.current?.setText("");
    setText("");
  };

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
  useEffect(() => {
    setResponder(Layer.Base, () => {
      const textarea = textareaRef.current;
      if (disabled || !textarea || textarea.plainText.length === 0) {
        return false;
      }
      clearPrompt();
      return true;
    });
    return () => setResponder(Layer.Base, null);
  }, [disabled, setResponder]);

  return (
    <box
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
          onContentChange={() => setText(textareaRef.current?.plainText ?? "")}
          onSubmit={handleSubmit}
        />
        <StatusBar />
      </box>
    </box>
  );
}
