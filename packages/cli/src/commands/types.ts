import type {
  DialogContextValue,
  SessionContextValue,
  ToastContextValue,
} from "../providers";

/** Services a command may use when it runs. */
export type CommandContext = {
  exit: () => void;
  toast: ToastContextValue;
  dialog: DialogContextValue;
  session: SessionContextValue;
};

export type Command = {
  /** Name typed after the slash, e.g. `theme` for `/theme`. */
  name: string;
  description: string;
  /**
   * Runs the command. Commands without an action are inserted into the prompt
   * as `/name ` so the user can type arguments.
   */
  action?: (ctx: CommandContext) => void | Promise<void>;
};
