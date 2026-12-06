import type { ReactNode } from "react";
import { useDialog, useTheme } from "../../providers";
import { DialogSearchList } from "../dialog-search-list";

export type Option = {
  key: string;
  label: string;
  description?: string;
};

type OptionDialogProps<T extends Option> = {
  options: readonly T[];
  currentKey: string;
  onSelect: (option: T) => void;
  placeholder?: string;
  /** Extra content on the right of a row (e.g. a color mark). */
  renderAccessory?: (option: T, isSelected: boolean) => ReactNode;
};

const matches = (option: Option, query: string) => {
  const needle = query.toLowerCase();
  return (
    option.label.toLowerCase().includes(needle) ||
    (option.description?.toLowerCase().includes(needle) ?? false)
  );
};
const optionKey = (option: Option) => option.key;

/**
 * A searchable single-choice dialog: label, muted description, and a dot
 * marking the current choice. Picking an option closes the dialog.
 */
export function OptionDialog<T extends Option>({
  options,
  currentKey,
  onSelect,
  placeholder = "Search",
  renderAccessory,
}: OptionDialogProps<T>) {
  const dialog = useDialog();
  const { colors } = useTheme();
  const labelWidth = Math.max(...options.map((o) => o.label.length)) + 2;

  return (
    <DialogSearchList
      items={options}
      initialKey={currentKey}
      onSelect={(option) => {
        onSelect(option);
        dialog.close();
      }}
      filterFn={matches}
      getKey={optionKey}
      placeholder={placeholder}
      emptyText="No matches"
      renderItem={(option, isSelected) => {
        const fg = isSelected ? colors.selectionText : colors.text;
        const muted = isSelected ? colors.selectionText : colors.textMuted;
        return (
          <box flexDirection="row" width="100%">
            <box width={3} flexShrink={0}>
              <text selectable={false} fg={fg}>
                {option.key === currentKey ? " •" : ""}
              </text>
            </box>
            <box width={labelWidth} flexShrink={0}>
              <text selectable={false} fg={fg}>
                {option.label}
              </text>
            </box>
            <box flexGrow={1} flexShrink={1} overflow="hidden">
              <text selectable={false} fg={muted}>
                {option.description ?? ""}
              </text>
            </box>
            {renderAccessory && (
              <box flexShrink={0} paddingRight={1}>
                {renderAccessory(option, isSelected)}
              </box>
            )}
          </box>
        );
      }}
    />
  );
}
