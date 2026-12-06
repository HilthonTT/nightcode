import { useKeyboard } from "@opentui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  COMMANDS,
  type Command,
  filterCommands,
  getCommandQuery,
} from "../../commands";
import {
  type ListSelection,
  useListSelection,
} from "../../hooks/use-list-selection";
import { Layer, useKeyboardLayer } from "../../providers";

export type CommandMenuState = {
  isOpen: boolean;
  commands: readonly Command[];
  selection: ListSelection;
  selectedCommand: Command | undefined;
  /** Hide the menu until the prompt text changes again. */
  dismiss: () => void;
};

/**
 * Slash-command menu state, derived from the prompt text. Owns the
 * `command` keyboard layer while open.
 */
export function useCommandMenu(text: string): CommandMenuState {
  const { push, pop, isTopLayer } = useKeyboardLayer();
  const [dismissedText, setDismissedText] = useState<string | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const query = getCommandQuery(text);
  const isOpen = query !== null && dismissedText !== text;
  const commands = useMemo(
    () => (query === null ? [] : filterCommands(COMMANDS, query)),
    [query],
  );

  const selection = useListSelection({
    count: commands.length,
    active: isOpen && isTopLayer(Layer.Command),
  });
  const { reset } = selection;

  const dismiss = () => setDismissedText(text);

  // Typing again re-opens a dismissed menu and starts from the top.
  useEffect(() => {
    setDismissedText(null);
    reset();
    // reset only touches refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // Keep the keyboard layer in sync with visibility.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    // ctrl+c while the menu is open closes the menu first.
    push(Layer.Command, () => {
      setDismissedText(textRef.current);
      return true;
    });
    return () => pop(Layer.Command);
  }, [isOpen, push, pop]);

  useKeyboard((key) => {
    if (isOpen && key.name === "escape" && isTopLayer(Layer.Command)) {
      key.preventDefault();
      dismiss();
    }
  });

  return {
    isOpen,
    commands,
    selection,
    selectedCommand: commands[selection.selectedIndex],
    dismiss,
  };
}
