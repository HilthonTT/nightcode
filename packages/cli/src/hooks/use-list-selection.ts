import type { ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { type RefObject, useEffect, useId, useRef, useState } from "react";
import { clampIndex } from "../lib/list-navigation";

type UseListSelectionOptions = {
  /** Number of items currently shown. */
  count: number;
  /** Only react to arrow keys while true (e.g. when this list owns the top keyboard layer). */
  active: boolean;
  initialIndex?: number;
  /** Called whenever the user moves the selection (keyboard or mouse). */
  onHighlight?: (index: number) => void;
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
  active,
  initialIndex = 0,
  onHighlight,
}: UseListSelectionOptions): ListSelection {
  const [rawIndex, setRawIndex] = useState(initialIndex);
  const scrollRef = useRef<ScrollBoxRenderable>(null);
  const idPrefix = useId();
  const selectedIndex = clampIndex(rawIndex, count);
  const rowId = (index: number) => `${idPrefix}-row-${index}`;

  const select = (index: number) => {
    const next = clampIndex(index, count);
    setRawIndex(next);
    if (count > 0) {
      onHighlight?.(next);
    }
  };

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

  useKeyboard((key) => {
    if (!active || count === 0) {
      return;
    }
    if (key.name === "up") {
      key.preventDefault();
      select(selectedIndex - 1);
    } else if (key.name === "down") {
      key.preventDefault();
      select(selectedIndex + 1);
    }
  });

  return { selectedIndex, scrollRef, rowId, select, reset };
}
