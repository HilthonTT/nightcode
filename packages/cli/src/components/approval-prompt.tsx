import { TextAttributes } from "@opentui/core";
import { useEffect, useState } from "react";
import {
  type ApprovalChoice,
  type ApprovalRequest,
  Layer,
  useKeyboardLayer,
  useLayerKeys,
  usePermissions,
  useTheme,
} from "../providers";
import { FileDiff } from "./file-diff";
import { PromptBorderChars } from "./ui/borders";
import { KeyHints } from "./ui/key-hints";

type Option = { choice: ApprovalChoice; label: string; key: string };

function optionsFor(request: ApprovalRequest): Option[] {
  const always =
    request.toolName === "bash"
      ? "Yes, and always allow this command in this project"
      : "Yes, and allow all file edits until I quit";
  return [
    { choice: "once", label: "Yes", key: "1" },
    { choice: "always", label: always, key: "2" },
    {
      choice: "deny",
      label: "No, stop and tell the agent what to do",
      key: "3",
    },
  ];
}

function titleFor(request: ApprovalRequest): string {
  const preview = request.preview;
  if (preview?.kind === "command") {
    return "Run this command?";
  }
  if (preview?.kind === "diff") {
    return preview.isNew
      ? `Create ${preview.path}?`
      : `Make this edit to ${preview.path}?`;
  }
  return `Allow ${request.toolName}?`;
}

/**
 * Asks before the agent changes files or runs commands. Owns the keyboard
 * while open: ↑/↓ and Enter, or 1/2/3 (y/n); Esc and Ctrl+C deny.
 */
export function ApprovalPrompt() {
  const { current, answer } = usePermissions();
  if (!current) {
    return null;
  }
  return <ApprovalPanel key={current.id} request={current} onAnswer={answer} />;
}

function ApprovalPanel({
  request,
  onAnswer,
}: {
  request: ApprovalRequest;
  onAnswer: (choice: ApprovalChoice) => void;
}) {
  const { colors } = useTheme();
  const { push, pop } = useKeyboardLayer();
  const options = optionsFor(request);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    push(Layer.Approval, () => {
      onAnswer("deny");
      return true;
    });
    return () => pop(Layer.Approval);
  }, [push, pop, onAnswer]);

  useLayerKeys(Layer.Approval, (key) => {
    const byKey = options.find(
      (option) =>
        option.key === key.name ||
        (key.name === "y" && option.choice === "once") ||
        (key.name === "n" && option.choice === "deny"),
    );
    if (byKey) {
      onAnswer(byKey.choice);
      return true;
    }
    switch (key.name) {
      case "up":
        setSelected((i) => (i + options.length - 1) % options.length);
        return true;
      case "down":
      case "tab":
        setSelected((i) => (i + 1) % options.length);
        return true;
      case "return":
      case "enter":
        onAnswer(options[selected]!.choice);
        return true;
      case "escape":
        onAnswer("deny");
        return true;
      default:
        return true; // Nothing else reaches the prompt while asking.
    }
  });

  const preview = request.preview;
  return (
    <box
      width="100%"
      border={["left"]}
      borderColor={colors.info}
      customBorderChars={PromptBorderChars}
    >
      <box
        flexDirection="column"
        width="100%"
        paddingX={2}
        paddingY={1}
        gap={1}
        backgroundColor={colors.surface}
      >
        <text fg={colors.text} attributes={TextAttributes.BOLD}>
          {titleFor(request)}
        </text>
        {preview?.kind === "command" && (
          <box flexDirection="column">
            <text fg={colors.text} wrapMode="word">
              <span fg={colors.info}>$ </span>
              {preview.command}
            </text>
            {preview.description && (
              <text fg={colors.textMuted} wrapMode="word">
                {preview.description}
              </text>
            )}
          </box>
        )}
        {preview?.kind === "diff" && (
          <FileDiff
            diff={preview.diff}
            path={preview.path}
            maxRows={14}
            background={colors.surface}
          />
        )}
        <box flexDirection="column">
          {options.map((option, i) => {
            const isSelected = i === selected;
            return (
              <text
                key={option.choice}
                fg={isSelected ? colors.info : colors.text}
                attributes={isSelected ? TextAttributes.BOLD : 0}
              >
                {isSelected ? "› " : "  "}
                {option.key}. {option.label}
              </text>
            );
          })}
        </box>
        <KeyHints
          hints={[
            { keys: "↑↓", label: "select" },
            { keys: "enter", label: "confirm" },
            { keys: "esc", label: "deny" },
          ]}
        />
      </box>
    </box>
  );
}
