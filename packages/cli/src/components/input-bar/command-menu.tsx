import { TextAttributes } from "@opentui/core";
import { COMMANDS, type Command } from "../../commands";
import type { ListSelection } from "../../hooks/use-list-selection";
import { useTheme } from "../../providers";

const MAX_VISIBLE_ITEMS = 8;

// Fixed-width name column so every description starts at the same column.
const NAME_COLUMN_WIDTH =
  Math.max(...COMMANDS.map((cmd) => cmd.name.length)) + 4;

type CommandMenuProps = {
  commands: readonly Command[];
  selection: ListSelection;
  onExecute: (command: Command) => void;
};

export function CommandMenu({
  commands,
  selection,
  onExecute,
}: CommandMenuProps) {
  const { colors } = useTheme();
  const { selectedIndex, scrollRef, rowId, select } = selection;

  if (commands.length === 0) {
    return (
      <box paddingX={1}>
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          No matching commands
        </text>
      </box>
    );
  }

  return (
    <scrollbox
      ref={scrollRef}
      height={Math.min(commands.length, MAX_VISIBLE_ITEMS)}
    >
      {commands.map((cmd, i) => {
        const isSelected = i === selectedIndex;
        return (
          <box
            key={cmd.name}
            id={rowId(i)}
            flexDirection="row"
            paddingX={1}
            height={1}
            overflow="hidden"
            backgroundColor={isSelected ? colors.selection : undefined}
            onMouseMove={() => {
              if (!isSelected) {
                select(i);
              }
            }}
            onMouseDown={() => onExecute(cmd)}
          >
            <box width={NAME_COLUMN_WIDTH} flexShrink={0}>
              <text
                selectable={false}
                fg={isSelected ? colors.selectionText : colors.text}
              >
                /{cmd.name}
              </text>
            </box>
            <box flexGrow={1} flexShrink={1} overflow="hidden">
              <text
                selectable={false}
                fg={isSelected ? colors.selectionText : colors.textMuted}
              >
                {cmd.description}
              </text>
            </box>
          </box>
        );
      })}
    </scrollbox>
  );
}
