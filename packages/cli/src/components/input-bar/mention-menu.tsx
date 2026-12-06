import { TextAttributes } from "@opentui/core";
import type { ListSelection } from "../../hooks/use-list-selection";
import type { MentionCandidate } from "../../lib/mentions";
import { useTheme } from "../../providers";

const DEFAULT_MAX_VISIBLE_ITEMS = 8;

type MentionMenuProps = {
  candidates: readonly MentionCandidate[];
  selection: ListSelection;
  onExecute: (candidate: MentionCandidate) => void;
  /** Rows available for the list; fewer are shown on short terminals. */
  maxVisibleItems?: number;
};

/** Files and folders matching the `@mention` being typed. */
export function MentionMenu({
  candidates,
  selection,
  onExecute,
  maxVisibleItems = DEFAULT_MAX_VISIBLE_ITEMS,
}: MentionMenuProps) {
  const { colors } = useTheme();
  const { selectedIndex, scrollRef, rowId, select } = selection;

  if (candidates.length === 0) {
    return (
      <box paddingX={1}>
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          No matching files or folders
        </text>
      </box>
    );
  }

  return (
    <scrollbox
      ref={scrollRef}
      height={Math.max(1, Math.min(candidates.length, maxVisibleItems))}
    >
      {candidates.map((candidate, i) => {
        const isSelected = i === selectedIndex;
        const fg = isSelected ? colors.selectionText : colors.text;
        const muted = isSelected ? colors.selectionText : colors.textMuted;
        return (
          <box
            key={candidate.path}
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
            onMouseDown={() => onExecute(candidate)}
          >
            <box flexGrow={1} flexShrink={1} overflow="hidden">
              <text selectable={false} fg={fg}>
                {candidate.path}
              </text>
            </box>
            <box width={8} flexShrink={0} alignItems="flex-end">
              <text selectable={false} fg={muted}>
                {candidate.kind === "directory" ? "folder" : "file"}
              </text>
            </box>
          </box>
        );
      })}
    </scrollbox>
  );
}
