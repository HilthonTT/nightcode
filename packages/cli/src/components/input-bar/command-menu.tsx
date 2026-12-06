import { TextAttributes } from "@opentui/core";
import { COMMANDS, type Command, type CommandMatch } from "../../commands";
import type { ListSelection } from "../../hooks/use-list-selection";
import { useTheme } from "../../providers";

const DEFAULT_MAX_VISIBLE_ITEMS = 8;

// Fixed-width name column so every description starts at the same column.
const NAME_COLUMN_WIDTH =
  Math.max(...COMMANDS.map((cmd) => cmd.name.length)) + 4;

type CommandMenuProps = {
  matches: readonly CommandMatch[];
  selection: ListSelection;
  onExecute: (command: Command) => void;
  /** Rows available for the list; fewer are shown on short terminals. */
  maxVisibleItems?: number;
};

export function CommandMenu({
  matches,
  selection,
  onExecute,
  maxVisibleItems = DEFAULT_MAX_VISIBLE_ITEMS,
}: CommandMenuProps) {
  const { colors } = useTheme();
  const { selectedIndex, scrollRef, rowId, select } = selection;

  if (matches.length === 0) {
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
      height={Math.max(1, Math.min(matches.length, maxVisibleItems))}
    >
      {matches.map(({ command, nameMatch }, i) => {
        const isSelected = i === selectedIndex;
        const fg = isSelected ? colors.selectionText : colors.text;
        const muted = isSelected ? colors.selectionText : colors.textMuted;
        const highlight = isSelected ? colors.selectionText : colors.primary;
        const { name } = command;

        return (
          <box
            key={name}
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
            onMouseDown={() => onExecute(command)}
          >
            <box width={NAME_COLUMN_WIDTH} flexShrink={0}>
              <text selectable={false} fg={fg}>
                /
                {nameMatch ? (
                  <>
                    {name.slice(0, nameMatch.start)}
                    <b fg={highlight}>
                      {name.slice(nameMatch.start, nameMatch.end)}
                    </b>
                    {name.slice(nameMatch.end)}
                  </>
                ) : (
                  name
                )}
              </text>
            </box>
            <box flexGrow={1} flexShrink={1} overflow="hidden">
              <text selectable={false} fg={muted}>
                {command.description}
              </text>
            </box>
          </box>
        );
      })}
    </scrollbox>
  );
}
