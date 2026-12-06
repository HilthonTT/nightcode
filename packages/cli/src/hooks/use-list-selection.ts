import type { ScrollBoxRenderable } from "@opentui/core";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { clampIndex } from "../lib/list-navigation";
import { type LayerId, useLayerKeys } from "../providers/keyboard-layer";

type UseListSelectionOptions = {
  /** Number of items currently shown. */
  count: number;
  /** Keyboard layer whose up/down keys move this selection. */
  layer: LayerId;
  initialIndex?: number;
  /** Called when the user moves the selection with the keyboard. */
  onKeyboardMove?: (index: number) => void;
};

export type ListSelection = {
  selectedIndex: number;
  scrollRef: RefObject<ScrollBoxRenderable | null>;
  /** Stable id for the row at `index`, so it can be scrolled into view. */
  rowId: (index: number) => string;
  /** Select a row, e.g. on mouse hover. */
  select: (index: number) => void;
  /** Jump back to the first row, e.g. after the filter text changed. */
  reset: () => void;
};

/**
 * Shared selection state for scrollable pick lists: up/down navigation,
 * clamping when the list shrinks, and keeping the selected row in view.
 */
export function useListSelection({
  count,
  layer,
  initialIndex = 0,
  onKeyboardMove,
}: UseListSelectionOptions): ListSelection {
  const [rawIndex, setRawIndex] = useState(initialIndex);
  const scrollRef = useRef<ScrollBoxRenderable>(null);
  const idPrefix = useId();
  const selectedIndex = clampIndex(rawIndex, count);

  const rowId = (index: number) => `${idPrefix}-row-${index}`;
  const select = (index: number) => setRawIndex(clampIndex(index, count));
  const reset = () => {
    setRawIndex(0);
    scrollRef.current?.scrollTo(0);
  };

  useEffect(() => {
    if (count > 0) {
      scrollRef.current?.scrollChildIntoView(
        `${idPrefix}-row-${selectedIndex}`,
      );
    }
  }, [idPrefix, selectedIndex, count]);

  useLayerKeys(
    layer,
    (key) => {
      const delta = key.name === "up" ? -1 : key.name === "down" ? 1 : 0;
      if (delta === 0) {
        return false;
      }
      const next = clampIndex(selectedIndex + delta, count);
      setRawIndex(next);
      onKeyboardMove?.(next);
      return true;
    },
    count > 0,
  );

  return { selectedIndex, scrollRef, rowId, select, reset };
}
