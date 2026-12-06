import { RGBA, TextAttributes } from "@opentui/core";
import { useTerminalDimensions } from "@opentui/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { Layer, useKeyboardLayer, useLayerKeys } from "./keyboard-layer";
import { useTheme } from "./theme";

export type DialogConfig = {
  title: string;
  children: ReactNode;
};

export type DialogContextValue = {
  open: (config: DialogConfig) => void;
  close: () => void;
};

const DialogContext = createContext<DialogContextValue | null>(null);

const DIALOG_MAX_WIDTH = 60;
/** Margin kept free around the dialog on small terminals. */
const DIALOG_MARGIN = 2;
/**
 * Rows the dialog frame uses besides its content: margins, vertical padding,
 * title row with its bottom padding, and the gap below the title.
 */
export const DIALOG_CHROME_ROWS = DIALOG_MARGIN * 2 + 2 + 2 + 1;
const BACKDROP = RGBA.fromInts(0, 0, 0, 150);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<DialogConfig | null>(null);
  const { push, pop } = useKeyboardLayer();

  const close = useCallback(() => {
    setCurrent(null);
    pop(Layer.Dialog);
  }, [pop]);

  const open = useCallback(
    (config: DialogConfig) => {
      setCurrent(config);
      push(Layer.Dialog, () => {
        close();
        return true;
      });
    },
    [push, close],
  );

  const value = useMemo(() => ({ open, close }), [open, close]);

  return (
    <DialogContext.Provider value={value}>
      {children}
      {current && <DialogFrame config={current} onClose={close} />}
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogContextValue {
  const value = useContext(DialogContext);
  if (!value) {
    throw new Error("useDialog must be used within a DialogProvider");
  }
  return value;
}

type DialogFrameProps = {
  config: DialogConfig;
  onClose: () => void;
};

function DialogFrame({ config, onClose }: DialogFrameProps) {
  const { width, height } = useTerminalDimensions();
  const { colors } = useTheme();

  useLayerKeys(Layer.Dialog, (key) => {
    if (key.name !== "escape") {
      return false;
    }
    onClose();
    return true;
  });

  return (
    <box
      position="absolute"
      left={0}
      top={0}
      width={width}
      height={height}
      justifyContent="center"
      alignItems="center"
      backgroundColor={BACKDROP}
      zIndex={100}
      onMouseDown={onClose}
    >
      <box
        width={Math.max(
          1,
          Math.min(DIALOG_MAX_WIDTH, width - DIALOG_MARGIN * 2),
        )}
        maxHeight={Math.max(1, height - DIALOG_MARGIN * 2)}
        overflow="hidden"
        backgroundColor={colors.dialogSurface}
        paddingX={4}
        paddingY={1}
        flexDirection="column"
        gap={1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <box
          paddingBottom={1}
          flexDirection="row"
          alignItems="center"
          justifyContent="space-between"
        >
          <text fg={colors.text} attributes={TextAttributes.BOLD}>
            {config.title}
          </text>
          <text
            fg={colors.textMuted}
            attributes={TextAttributes.DIM}
            onMouseDown={onClose}
          >
            esc
          </text>
        </box>
        <box flexGrow={1}>{config.children}</box>
      </box>
    </box>
  );
}
