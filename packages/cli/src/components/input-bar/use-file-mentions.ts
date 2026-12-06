import { useCallback, useEffect, useState } from "react";
import {
  type ListSelection,
  useListSelection,
} from "../../hooks/use-list-selection";
import {
  findActiveMention,
  getMentionCandidates,
  type MentionCandidate,
  type MentionMatch,
} from "../../lib/mentions";
import { Layer, useKeyboardLayer, useLayerKeys } from "../../providers";

export type FileMentionState = {
  isOpen: boolean;
  mention: MentionMatch | null;
  candidates: readonly MentionCandidate[];
  selection: ListSelection;
  selectedCandidate: MentionCandidate | undefined;
  /** Feed every text or cursor change here. */
  sync: (text: string, cursorOffset: number) => void;
};

const sameMention = (a: MentionMatch | null, b: MentionMatch | null) =>
  a?.start === b?.start && a?.end === b?.end && a?.query === b?.query;

/**
 * `@path` completion for the prompt: tracks the mention under the cursor,
 * loads matching files and folders under `root`, and owns the `mention`
 * keyboard layer while open.
 */
export function useFileMentions(root: string): FileMentionState {
  const { push, pop } = useKeyboardLayer();
  const [mention, setMention] = useState<MentionMatch | null>(null);
  const [candidates, setCandidates] = useState<readonly MentionCandidate[]>([]);
  const isOpen = mention !== null;

  const selection = useListSelection({
    count: candidates.length,
    layer: Layer.Mention,
  });
  const { reset } = selection;

  const close = useCallback(() => setMention(null), []);

  const sync = (text: string, cursorOffset: number) => {
    const next = findActiveMention(text, cursorOffset);
    if (!sameMention(mention, next)) {
      setMention(next);
      reset();
    }
  };

  // Reload candidates whenever the query changes; drop stale results.
  const query = mention?.query ?? null;
  useEffect(() => {
    if (query === null) {
      setCandidates([]);
      return;
    }
    let ignore = false;
    void getMentionCandidates(query, root).then((found) => {
      if (!ignore) {
        setCandidates(found);
      }
    });
    return () => {
      ignore = true;
    };
  }, [query, root]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    push(Layer.Mention, () => {
      close();
      return true;
    });
    return () => pop(Layer.Mention);
  }, [isOpen, push, pop, close]);

  useLayerKeys(Layer.Mention, (key) => {
    if (key.name !== "escape") {
      return false;
    }
    close();
    return true;
  });

  return {
    isOpen,
    mention,
    candidates,
    selection,
    selectedCandidate: candidates[selection.selectedIndex],
    sync,
  };
}
