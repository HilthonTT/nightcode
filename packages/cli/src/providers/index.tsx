import type { ReactNode } from "react";
import type { PreferencesStore } from "../lib/preferences";
import { AppContextProvider } from "./app";
import { DialogProvider } from "./dialog";
import { KeyboardLayerProvider } from "./keyboard-layer";
import { PromptConfigProvider } from "./prompt-config";
import { ThemeProvider } from "./theme";
import { ToastProvider } from "./toast";

const noop = () => {};

export type AppProvidersProps = {
  children: ReactNode;
  preferences: PreferencesStore;
  onExit: () => void;
  /** Working directory shown in the status bar. */
  cwd?: string;
  /** Absolute project directory (for @mentions). */
  root?: string;
  onPrompt?: (text: string) => void;
};

/**
 * All app-wide providers in dependency order:
 * app → theme → prompt config → keyboard layers → toasts → dialogs. Dialog content
 * can use every other provider; toasts still draw above dialogs (zIndex).
 */
export function AppProviders({
  children,
  preferences,
  onExit,
  cwd = "",
  root = process.cwd(),
  onPrompt = noop,
}: AppProvidersProps) {
  return (
    <AppContextProvider exit={onExit} cwd={cwd} root={root} onPrompt={onPrompt}>
      <ThemeProvider preferences={preferences}>
        <PromptConfigProvider preferences={preferences}>
          <KeyboardLayerProvider onExit={onExit}>
            <ToastProvider>
              <DialogProvider>{children}</DialogProvider>
            </ToastProvider>
          </KeyboardLayerProvider>
        </PromptConfigProvider>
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
  type PromptConfigContextValue,
  usePromptConfig,
} from "./prompt-config";
export { type ThemeContextValue, useTheme } from "./theme";
export {
  type ToastContextValue,
  type ToastOptions,
  type ToastVariant,
  useToast,
} from "./toast";
