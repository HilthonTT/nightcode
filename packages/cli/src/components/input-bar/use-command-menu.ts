import { useCallback, useEffect, useMemo, useState } from "react";
import {
  COMMANDS,
  type Command,
  type CommandMatch,
  getCommandQuery,
  matchCommands,
} from "../../commands";
import {
  type ListSelection,
  useListSelection,
} from "../../hooks/use-list-selection";
import { Layer, useKeyboardLayer, useLayerKeys } from "../../providers";

export type CommandMenuState = {
  isOpen: boolean;
  matches: readonly CommandMatch[];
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
  const matches = useMemo(
    () => (query === null ? [] : matchCommands(COMMANDS, query)),
    [query],
  );

  const selection = useListSelection({
    count: matches.length,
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
    matches,
    selection,
    selectedCommand: matches[selection.selectedIndex]?.command,
    handleTextChange,
  };
}
