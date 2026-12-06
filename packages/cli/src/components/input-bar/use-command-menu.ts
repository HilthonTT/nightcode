import { useCallback, useEffect, useMemo, useState } from "react";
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
import { Layer, useKeyboardLayer, useLayerKeys } from "../../providers";

export type CommandMenuState = {
  isOpen: boolean;
  commands: readonly Command[];
  selection: ListSelection;
  selectedCommand: Command | undefined;
  /** Feed every prompt change here; it re-opens a dismissed menu. */
  handleTextChange: (text: string) => void;
};

/**
 * Slash-command menu state, derived from the prompt text. Owns the
 * `command` keyboard layer while open.
 */
export function useCommandMenu(): CommandMenuState {
  const { push, pop } = useKeyboardLayer();
  const [text, setText] = useState("");
  const [dismissed, setDismissed] = useState(false);

  const query = getCommandQuery(text);
  const isOpen = query !== null && !dismissed;
  const commands = useMemo(
    () => (query === null ? [] : filterCommands(COMMANDS, query)),
    [query],
  );

  const selection = useListSelection({
    count: commands.length,
    layer: Layer.Command,
  });

  const handleTextChange = (next: string) => {
    setText(next);
    setDismissed(false);
    selection.reset();
  };

  // Keep the keyboard layer in sync with visibility. Ctrl+C while the menu
  // is open closes the menu first.
  const dismiss = useCallback(() => setDismissed(true), []);
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    push(Layer.Command, () => {
      dismiss();
      return true;
    });
    return () => pop(Layer.Command);
  }, [isOpen, push, pop, dismiss]);

  useLayerKeys(Layer.Command, (key) => {
    if (key.name !== "escape") {
      return false;
    }
    dismiss();
    return true;
  });

  return {
    isOpen,
    commands,
    selection,
    selectedCommand: commands[selection.selectedIndex],
    handleTextChange,
  };
}
