import { type ReactNode, useState } from "react";
import { createFileHistoryStore, type HistoryStore } from "../lib/history";
import type { PreferencesStore } from "../lib/preferences";
import {
  createFileProjectSettings,
  type ProjectSettingsStore,
} from "../lib/project-settings";
import { AppContextProvider } from "./app";
import { DialogProvider } from "./dialog";
import { KeyboardLayerProvider } from "./keyboard-layer";
import { PermissionsProvider } from "./permissions";
import { PromptConfigProvider } from "./prompt-config";
import { SessionActionsProvider } from "./session-actions";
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
  /** Prompt history; defaults to ~/.nightcode/history.json. */
  history?: HistoryStore;
  /** Permission rules; defaults to <root>/.nightcode/settings.json. */
  projectSettings?: ProjectSettingsStore;
};

/**
 * All app-wide providers in dependency order: app → theme → prompt config →
 * keyboard layers → permissions → session actions → toasts → dialogs. Dialog
 * content can use every other provider; toasts still draw above dialogs.
 */
export function AppProviders({
  children,
  preferences,
  onExit,
  cwd = "",
  root = process.cwd(),
  onPrompt = noop,
  history,
  projectSettings,
}: AppProvidersProps) {
  const [stores] = useState(() => ({
    history: history ?? createFileHistoryStore(),
    projectSettings: projectSettings ?? createFileProjectSettings(root),
  }));
  return (
    <AppContextProvider
      exit={onExit}
      cwd={cwd}
      root={root}
      onPrompt={onPrompt}
      history={stores.history}
      projectSettings={stores.projectSettings}
    >
      <ThemeProvider preferences={preferences}>
        <PromptConfigProvider preferences={preferences}>
          <KeyboardLayerProvider onExit={onExit}>
            <PermissionsProvider>
              <SessionActionsProvider>
                <ToastProvider>
                  <DialogProvider>{children}</DialogProvider>
                </ToastProvider>
              </SessionActionsProvider>
            </PermissionsProvider>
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
  type ApprovalChoice,
  type ApprovalRequest,
  type PermissionsContextValue,
  usePermissions,
} from "./permissions";
export {
  type PromptConfigContextValue,
  usePromptConfig,
} from "./prompt-config";
export {
  type SessionActions,
  useProvideSessionActions,
  useSessionActions,
} from "./session-actions";
export { type ThemeContextValue, useTheme } from "./theme";
export {
  type ToastContextValue,
  type ToastOptions,
  type ToastVariant,
  useToast,
} from "./toast";
