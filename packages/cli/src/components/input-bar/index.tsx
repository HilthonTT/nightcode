import type {
  BoxRenderable,
  KeyBinding,
  TextareaRenderable,
} from "@opentui/core";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  COMMANDS,
  type Command,
  findExactCommand,
  useCommandRunner,
} from "../../commands";
import type { HistoryStore } from "../../lib/history";
import { applyMention, type MentionCandidate } from "../../lib/mentions";
import {
  Layer,
  useApp,
  useKeyboardLayer,
  useLayerKeys,
  usePromptConfig,
  useTheme,
} from "../../providers";
import { StatusBar } from "../status-bar";
import { PromptBorderChars } from "../ui/borders";
import { type KeyHint, KeyHints } from "../ui/key-hints";
import { CommandMenu } from "./command-menu";
import { MentionMenu } from "./mention-menu";
import { useCommandMenu } from "./use-command-menu";
import { useFileMentions } from "./use-file-mentions";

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
  { keys: "↑", label: "history" },
  { keys: "/", label: "commands" },
  { keys: "@", label: "files" },
];

const MENU_HINTS: readonly KeyHint[] = [
  { keys: "↑↓", label: "select" },
  { keys: "tab", label: "complete" },
  { keys: "enter", label: "run" },
  { keys: "esc", label: "close" },
];

const MENTION_HINTS: readonly KeyHint[] = [
  { keys: "↑↓", label: "select" },
  { keys: "enter", label: "insert" },
  { keys: "esc", label: "close" },
];

type InputBarProps = {
  /** Return false to refuse the prompt and keep it in the input. */
  onSubmit: (text: string) => unknown;
  disabled?: boolean;
  /**
   * Replaces the key hints under the prompt, e.g. with a spinner while a
   * reply streams. The exit confirmation still takes precedence.
   */
  activity?: ReactNode;
  /** Extra status (usage) on the right of the status bar. */
  status?: string;
};

export function InputBar({
  onSubmit,
  disabled = false,
  activity,
  status,
}: InputBarProps) {
  const textareaRef = useRef<TextareaRenderable>(null);
  const containerRef = useRef<BoxRenderable>(null);
  const { colors } = useTheme();
  const { agent, cycleAgent } = usePromptConfig();
  const { root, history } = useApp();
  const recall = usePromptHistory(history);
  const { isTopLayer, setInterruptResponder } = useKeyboardLayer();
  const runCommand = useCommandRunner();
  const menu = useCommandMenu();
  const mentions = useFileMentions(root);
  // The command menu wins when both could open (e.g. "/@x").
  const showMentions = mentions.isOpen && !menu.isOpen;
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
    mentions.sync(text, text.length);
  };
  const clearPrompt = () => setPrompt("");

  const syncFromTextarea = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    menu.handleTextChange(textarea.plainText);
    mentions.sync(textarea.plainText, textarea.cursorOffset);
  };

  const insertMention = (candidate: MentionCandidate) => {
    const textarea = textareaRef.current;
    if (!textarea || !mentions.mention) {
      return;
    }
    const next = applyMention(textarea.plainText, mentions.mention, candidate);
    textarea.replaceText(next.text);
    textarea.cursorOffset = next.cursor;
    menu.handleTextChange(next.text);
    mentions.sync(next.text, next.cursor);
  };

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
    if (showMentions) {
      if (mentions.selectedCandidate) {
        insertMention(mentions.selectedCandidate);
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

    if (onSubmit(value) === false) {
      return;
    }
    recall.add(value);
    clearPrompt();
  };

  // ↑ on the first line recalls older prompts, ↓ on the last line newer ones.
  useLayerKeys(Layer.Base, (key) => {
    const textarea = textareaRef.current;
    if (disabled || !textarea || (key.name !== "up" && key.name !== "down")) {
      return false;
    }
    const text = textarea.plainText;
    const cursor = textarea.cursorOffset;
    const onFirstLine = !text.slice(0, cursor).includes("\n");
    const onLastLine = !text.slice(cursor).includes("\n");
    const next =
      key.name === "up" && onFirstLine
        ? recall.older(text)
        : key.name === "down" && onLastLine
          ? recall.newer()
          : undefined;
    if (next === undefined) {
      return false;
    }
    setPrompt(next);
    return true;
  });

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
  useLayerKeys(Layer.Mention, (key) => {
    if (key.name !== "tab" || !mentions.selectedCandidate) {
      return false;
    }
    insertMention(mentions.selectedCandidate);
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
          {showMentions && (
            <box
              position="absolute"
              bottom="100%"
              left={0}
              width="100%"
              backgroundColor={colors.surface}
              zIndex={10}
            >
              <MentionMenu
                candidates={mentions.candidates}
                selection={mentions.selection}
                onExecute={insertMention}
                maxVisibleItems={menuRows}
              />
            </box>
          )}
          <textarea
            ref={textareaRef}
            focused={
              !disabled &&
              (isTopLayer(Layer.Base) ||
                isTopLayer(Layer.Command) ||
                isTopLayer(Layer.Mention))
            }
            keyBindings={PROMPT_KEY_BINDINGS}
            placeholder={PLACEHOLDER}
            textColor={colors.text}
            focusedTextColor={colors.text}
            cursorColor={accent}
            onContentChange={syncFromTextarea}
            onCursorChange={syncFromTextarea}
            onSubmit={handleSubmit}
          />
          <StatusBar extra={status} />
        </box>
      </box>
      <box paddingLeft={2} height={1}>
        {exitConfirm.armed ? (
          <text selectable={false} fg={colors.error}>
            Press ctrl+c again to exit
          </text>
        ) : menu.isOpen ? (
          <KeyHints hints={MENU_HINTS} />
        ) : showMentions ? (
          <KeyHints hints={MENTION_HINTS} />
        ) : (
          (activity ?? <KeyHints hints={PROMPT_HINTS} />)
        )}
      </box>
    </box>
  );
}

/**
 * Walks through sent prompts like a shell: `older` steps back (saving the
 * draft first), `newer` steps forward and finally restores the draft.
 */
function usePromptHistory(store: HistoryStore) {
  const entries = useRef<readonly string[] | null>(null);
  // Position from the end: 0 = the draft, 1 = the newest prompt, …
  const position = useRef(0);
  const draft = useRef("");

  const load = () => {
    entries.current ??= store.load();
    return entries.current;
  };

  return {
    older: (current: string): string | undefined => {
      const list = load();
      if (position.current >= list.length) {
        return undefined;
      }
      if (position.current === 0) {
        draft.current = current;
      }
      position.current++;
      return list[list.length - position.current];
    },
    newer: (): string | undefined => {
      if (position.current === 0) {
        return undefined;
      }
      position.current--;
      const list = load();
      return position.current === 0
        ? draft.current
        : list[list.length - position.current];
    },
    add: (prompt: string) => {
      store.add(prompt);
      entries.current = store.load();
      position.current = 0;
      draft.current = "";
    },
  };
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
