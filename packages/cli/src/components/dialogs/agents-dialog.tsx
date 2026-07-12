import { useCallback } from "react";
import { Mode } from "@nightcode/database";
import { useDialog } from "../../providers/dialog";
import { DialogSearchList } from "../dialog-search-list";

const AVAILABLE_MODES: Mode[] = [Mode.BUILD, Mode.PLAN];

type Props = {
  currentMode: Mode;
  onSelectMode: (mode: Mode) => void;
};

function getModeLabel(mode: Mode) {
  return mode == Mode.PLAN ? "Plan" : "Build";
}

export const AgentsDialogContent = ({ currentMode, onSelectMode }: Props) => {
  const dialog = useDialog();

  const handleSelect = useCallback(
    (nextMode: Mode) => {
      onSelectMode(nextMode);
      dialog.close();
    },
    [onSelectMode, dialog],
  );

  return (
    <DialogSearchList
      items={AVAILABLE_MODES}
      onSelect={handleSelect}
      filterFn={(item, query) =>
        getModeLabel(item).toLowerCase().includes(query.toLowerCase())
      }
      renderItem={(item, isSelected) => (
        <text selectable={false} fg={isSelected ? "black" : "white"}>
          {item === currentMode ? " • " : "   "}
          {getModeLabel(item)}
        </text>
      )}
      getKey={(item) => item}
      placeholder="Search agents"
      emptyText="No matching agents"
    />
  );
};
