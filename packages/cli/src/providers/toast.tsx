import { useTerminalDimensions } from "@opentui/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SplitBorderChars } from "../components/ui/borders";
import { useTheme } from "./theme";

export type ToastVariant = "success" | "error" | "info";

export type ToastOptions = {
  message: string;
  variant?: ToastVariant;
  /** Milliseconds before the toast hides. */
  duration?: number;
};

export type ToastContextValue = {
  show: (options: ToastOptions) => void;
};

export const DEFAULT_TOAST_DURATION = 3000;
const TOAST_MAX_WIDTH = 60;

type ActiveToast = Required<ToastOptions>;

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const show = useCallback(
    ({
      message,
      variant = "info",
      duration = DEFAULT_TOAST_DURATION,
    }: ToastOptions) => {
      clearTimer();
      setToast({ message, variant, duration });
      const handle = setTimeout(() => setToast(null), duration);
      // Do not keep the process alive just to hide a toast.
      handle.unref?.();
      timeoutRef.current = handle;
    },
    [clearTimer],
  );

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && <Toast toast={toast} />}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return value;
}

const TOAST_ICONS: Record<ToastVariant, string> = {
  success: "✓",
  error: "✗",
  info: "●",
};
/** Border + horizontal padding + icon column. */
const TOAST_CHROME_COLUMNS = 1 + 4 + 2;

function Toast({ toast }: { toast: ActiveToast }) {
  const { colors } = useTheme();
  const { width } = useTerminalDimensions();

  const accent: Record<ToastVariant, string> = {
    success: colors.success,
    error: colors.error,
    info: colors.info,
  };

  // Hug short messages; wrap long ones at TOAST_MAX_WIDTH.
  const boxWidth = Math.max(
    1,
    Math.min(
      TOAST_MAX_WIDTH,
      toast.message.length + TOAST_CHROME_COLUMNS,
      width - 4,
    ),
  );

  return (
    <box
      position="absolute"
      top={1}
      right={2}
      zIndex={200}
      width={boxWidth}
      flexDirection="row"
      gap={1}
      paddingX={2}
      paddingY={1}
      backgroundColor={colors.surface}
      borderColor={accent[toast.variant]}
      border={["left"]}
      customBorderChars={SplitBorderChars}
    >
      <text fg={accent[toast.variant]} flexShrink={0}>
        {TOAST_ICONS[toast.variant]}
      </text>
      <text fg={colors.text} wrapMode="word" flexGrow={1} flexShrink={1}>
        {toast.message}
      </text>
    </box>
  );
}
