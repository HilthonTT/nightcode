import type {
  DialogContextValue,
  PromptConfigContextValue,
  SessionActions,
  ToastContextValue,
} from "../providers";

/** Services a command may use when it runs. */
export type CommandContext = {
  exit: () => void;
  toast: ToastContextValue;
  dialog: DialogContextValue;
  promptConfig: PromptConfigContextValue;
  navigate: (path: string) => void;
  /** Current route, e.g. `/` or `/sessions/abc`. */
  pathname: string;
  /** The open session's actions; null on the home screen. */
  session: SessionActions | null;
};

export type Command = {
  /** Name typed after the slash, e.g. `theme` for `/theme`. */
  name: string;
  description: string;
  /**
   * Runs the command. Commands without an action are inserted into the prompt
   * as `/name ` so the user can type arguments. A thrown error or rejected
   * promise is shown as an error toast.
   */
  action?: (ctx: CommandContext) => void | Promise<void>;
};
