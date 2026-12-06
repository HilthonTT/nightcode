import { TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useListSelection } from "../hooks/use-list-selection";
import { Layer, useKeyboardLayer, useTheme } from "../providers";
import { DIALOG_CHROME_ROWS } from "../providers/dialog";
import { type KeyHint, KeyHints } from "./ui/key-hints";

const DEFAULT_MAX_VISIBLE_ITEMS = 6;
/** Rows the list adds around the items: search input, footer and gaps. */
const LIST_CHROME_ROWS = 4;
const FOOTER_HINTS: readonly KeyHint[] = [
  { keys: "↑↓", label: "move" },
  { keys: "enter", label: "select" },
];
/** Hovering previews an item only after the pointer rests this long. */
const HOVER_PREVIEW_DELAY_MS = 150;

type DialogSearchListProps<T> = {
  items: readonly T[];
  onSelect: (item: T) => void;
  /** Called when the highlighted item changes (arrow keys, filtering, resting hover). */
  onHighlight?: (item: T) => void;
  filterFn: (item: T, query: string) => boolean;
  renderItem: (item: T, isSelected: boolean) => ReactNode;
  getKey: (item: T) => string;
  /** Key (see `getKey`) of the item highlighted when the list first opens. */
  initialKey?: string;
  /** Upper bound on visible rows; fewer are shown on short terminals. */
  maxVisibleItems?: number;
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
  initialKey,
  maxVisibleItems = DEFAULT_MAX_VISIBLE_ITEMS,
  placeholder = "Search",
  emptyText = "No results",
}: DialogSearchListProps<T>) {
  const [query, setQuery] = useState("");
  const { isTopLayer } = useKeyboardLayer();
  const { colors } = useTheme();
  const { height } = useTerminalDimensions();
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const filtered = useMemo(
    () => filterItems(items, filterFn, query),
    [items, filterFn, query],
  );

  const [initialIndex] = useState(() => {
    const index = items.findIndex((item) => getKey(item) === initialKey);
    return Math.max(0, index);
  });

  const highlight = (index: number) => {
    const item = filtered[index];
    if (item) {
      onHighlight?.(item);
    }
  };

  const cancelHoverPreview = () => {
    if (hoverTimer.current) {
      clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
  };
  useEffect(
    () => () => {
      // Never fire a preview after the list is gone.
      if (hoverTimer.current) {
        clearTimeout(hoverTimer.current);
      }
    },
    [],
  );

  const { selectedIndex, scrollRef, rowId, select, reset } = useListSelection({
    count: filtered.length,
    layer: Layer.Dialog,
    initialIndex,
    onKeyboardMove: (index) => {
      cancelHoverPreview();
      highlight(index);
    },
  });

  const handleQueryChange = (value: string) => {
    setQuery(value);
    reset();
    cancelHoverPreview();
    // A new filter highlights its first match.
    const first = filterItems(items, filterFn, value)[0];
    if (first) {
      onHighlight?.(first);
    }
  };

  const handleHover = (index: number) => {
    if (index === selectedIndex) {
      return;
    }
    select(index);
    cancelHoverPreview();
    hoverTimer.current = setTimeout(
      () => highlight(index),
      HOVER_PREVIEW_DELAY_MS,
    );
  };

  const handleSubmit = () => {
    const item = filtered[selectedIndex];
    if (item) {
      cancelHoverPreview();
      onSelect(item);
    }
  };

  const visibleRows = Math.max(
    1,
    Math.min(
      filtered.length,
      maxVisibleItems,
      height - DIALOG_CHROME_ROWS - LIST_CHROME_ROWS,
    ),
  );

  return (
    <box flexDirection="column" gap={1}>
      <box flexDirection="row" gap={1}>
        <text selectable={false} fg={colors.primary}>
          ›
        </text>
        <input
          flexGrow={1}
          placeholder={placeholder}
          focused={isTopLayer(Layer.Dialog)}
          textColor={colors.text}
          onInput={handleQueryChange}
          onSubmit={handleSubmit}
        />
      </box>
      {filtered.length === 0 ? (
        <text fg={colors.textMuted} attributes={TextAttributes.DIM}>
          {emptyText}
        </text>
      ) : (
        <scrollbox ref={scrollRef} height={visibleRows}>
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
                onMouseMove={() => handleHover(i)}
                onMouseDown={() => {
                  cancelHoverPreview();
                  onSelect(item);
                }}
              >
                {renderItem(item, isSelected)}
              </box>
            );
          })}
        </scrollbox>
      )}
      <box flexDirection="row" justifyContent="space-between">
        <text selectable={false} fg={colors.textMuted}>
          {filtered.length === items.length
            ? `${items.length} items`
            : `${filtered.length} of ${items.length}`}
        </text>
        <KeyHints hints={FOOTER_HINTS} />
      </box>
    </box>
  );
}

function filterItems<T>(
  items: readonly T[],
  filterFn: (item: T, query: string) => boolean,
  query: string,
): readonly T[] {
  return query ? items.filter((item) => filterFn(item, query)) : items;
}
