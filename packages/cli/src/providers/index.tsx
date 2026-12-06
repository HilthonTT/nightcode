import type { ReactNode } from "react";
import type { PreferencesStore } from "../lib/preferences";
import { AppContextProvider } from "./app";
import { DialogProvider } from "./dialog";
import { KeyboardLayerProvider } from "./keyboard-layer";
import { ThemeProvider } from "./theme";
import { ToastProvider } from "./toast";

export type AppProvidersProps = {
  children: ReactNode;
  preferences: PreferencesStore;
  onExit: () => void;
};

/**
 * All app-wide providers in dependency order:
 * app → theme → keyboard layers → dialogs (use layers + theme) → toasts (drawn on top).
 */
export function AppProviders({
  children,
  preferences,
  onExit,
}: AppProvidersProps) {
  return (
    <AppContextProvider exit={onExit}>
      <ThemeProvider preferences={preferences}>
        <KeyboardLayerProvider onExit={onExit}>
          <DialogProvider>
            <ToastProvider>{children}</ToastProvider>
          </DialogProvider>
        </KeyboardLayerProvider>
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
export { type ThemeContextValue, useTheme } from "./theme";
export {
  type ToastContextValue,
  type ToastOptions,
  type ToastVariant,
  useToast,
} from "./toast";
