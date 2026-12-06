import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { type ReactNode, useState } from "react";
import { useListSelection } from "../hooks/use-list-selection";
import { Layer, useKeyboardLayer, useTheme } from "../providers";

const MAX_VISIBLE_ITEMS = 6;

type DialogSearchListProps<T> = {
  items: readonly T[];
  onSelect: (item: T) => void;
  /** Called when the highlighted item changes (arrow keys, hover, filtering). */
  onHighlight?: (item: T) => void;
  filterFn: (item: T, query: string) => boolean;
  renderItem: (item: T, isSelected: boolean) => ReactNode;
  getKey: (item: T) => string;
  /** Item highlighted when the list first opens. */
  initialItem?: T;
  placeholder?: string;
  emptyText?: string;
};

/** Filterable, keyboard- and mouse-driven pick list for use inside a dialog. */
export function DialogSearchList<T>({
  items,
  onSelect,
  onHighlight,
  filterFn,
  renderItem,
  getKey,
  initialItem,
  placeholder = "Search",
  emptyText = "No results",
}: DialogSearchListProps<T>) {
  const [query, setQuery] = useState("");
  const { isTopLayer } = useKeyboardLayer();
  const { colors } = useTheme();
  const active = isTopLayer(Layer.Dialog);

  const filtered = query
    ? items.filter((item) => filterFn(item, query))
    : items;

  const { selectedIndex, scrollRef, rowId, select, reset } = useListSelection({
    count: filtered.length,
    active,
    initialIndex: initialItem ? Math.max(0, items.indexOf(initialItem)) : 0,
    onHighlight: (index) => {
      const item = filtered[index];
      if (item) {
        onHighlight?.(item);
      }
    },
  });

  const handleQueryChange = (value: string) => {
    setQuery(value);
    reset();
    const nextFiltered = value
      ? items.filter((item) => filterFn(item, value))
      : items;
    const first = nextFiltered[0];
    if (first) {
      onHighlight?.(first);
    }
  };

  useKeyboard((key) => {
    if (!active || (key.name !== "return" && key.name !== "enter")) {
      return;
    }
    key.preventDefault();
    const item = filtered[selectedIndex];
    if (item) {
      onSelect(item);
    }
  });

  return (
    <box flexDirection="column" gap={1}>
      <input
        placeholder={placeholder}
        focused={active}
        textColor={colors.text}
        onInput={handleQueryChange}
      />
      {filtered.length === 0 ? (
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          {emptyText}
        </text>
      ) : (
        <scrollbox
          ref={scrollRef}
          height={Math.min(filtered.length, MAX_VISIBLE_ITEMS)}
        >
          {filtered.map((item, i) => {
            const isSelected = i === selectedIndex;
            return (
              <box
                key={getKey(item)}
                id={rowId(i)}
                flexDirection="row"
                height={1}
                overflow="hidden"
                backgroundColor={isSelected ? colors.selection : undefined}
                onMouseMove={() => {
                  if (i !== selectedIndex) {
                    select(i);
                  }
                }}
                onMouseDown={() => onSelect(item)}
              >
                {renderItem(item, isSelected)}
              </box>
            );
          })}
        </scrollbox>
      )}
    </box>
  );
}
