import type { ReactNode } from "react";
import type { PreferencesStore } from "../lib/preferences";
import { AppContextProvider } from "./app";
import { DialogProvider } from "./dialog";
import { KeyboardLayerProvider } from "./keyboard-layer";
import { SessionProvider } from "./session";
import { ThemeProvider } from "./theme";
import { ToastProvider } from "./toast";

export type AppProvidersProps = {
  children: ReactNode;
  preferences: PreferencesStore;
  onExit: () => void;
  /** Working directory shown in the status bar. */
  cwd?: string;
};

/**
 * All app-wide providers in dependency order:
 * app → theme → session → keyboard layers → toasts → dialogs. Dialog content
 * can use every other provider; toasts still draw above dialogs (zIndex).
 */
export function AppProviders({
  children,
  preferences,
  onExit,
  cwd = "",
}: AppProvidersProps) {
  return (
    <AppContextProvider exit={onExit} cwd={cwd}>
      <ThemeProvider preferences={preferences}>
        <SessionProvider preferences={preferences}>
          <KeyboardLayerProvider onExit={onExit}>
            <ToastProvider>
              <DialogProvider>{children}</DialogProvider>
            </ToastProvider>
          </KeyboardLayerProvider>
        </SessionProvider>
      </ThemeProvider>
    </AppContextProvider>
  );
}

export { type AppContextValue, useApp } from "./app";

export {
  type DialogConfig,
  type DialogContextValue,
  useDialog,
} from "./dialog";
export {
  type InterruptResponder,
  Layer,
  type LayerId,
  type LayerKeyHandler,
  useKeyboardLayer,
  useLayerKeys,
} from "./keyboard-layer";
export {
  NO_AGENT_NOTICE,
  type SessionContextValue,
  type SessionMessage,
  useSession,
} from "./session";
export { type ThemeContextValue, useTheme } from "./theme";
export {
  type ToastContextValue,
  type ToastOptions,
  type ToastVariant,
  useToast,
} from "./toast";
