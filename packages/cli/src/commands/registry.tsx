import { ThemeDialog } from "../components/dialogs/theme-dialog";
import type { Command } from "./types";

export const COMMANDS: readonly Command[] = [
  {
    name: "new",
    description: "Start a new conversation",
    action: ({ toast }) =>
      toast.show({ message: "Starting new conversation..." }),
  },
  {
    name: "agents",
    description: "Switch agents",
    action: ({ dialog }) =>
      dialog.open({
        title: "Select Agent",
        children: <text>Agent selection coming soon...</text>,
      }),
  },
  {
    name: "models",
    description: "Select AI model for generation",
    action: ({ dialog }) =>
      dialog.open({
        title: "Select Model",
        children: <text>Model selection coming soon...</text>,
      }),
  },
  {
    name: "sessions",
    description: "Browse past sessions",
    action: ({ toast }) => toast.show({ message: "Loading sessions..." }),
  },
  {
    name: "theme",
    description: "Change color theme",
    action: ({ dialog }) =>
      dialog.open({ title: "Select Theme", children: <ThemeDialog /> }),
  },
  {
    name: "login",
    description: "Sign in with your browser",
    action: ({ toast }) =>
      toast.show({ message: "Opening browser to sign in..." }),
  },
  {
    name: "logout",
    description: "Sign out of your account",
    action: ({ toast }) =>
      toast.show({ message: "Signed out", variant: "success" }),
  },
  {
    name: "upgrade",
    description: "Buy more credits",
    action: ({ toast }) =>
      toast.show({ message: "Opening credits checkout..." }),
  },
  {
    name: "usage",
    description: "Open billing portal in your browser",
    action: ({ toast }) => toast.show({ message: "Opening billing portal..." }),
  },
  {
    name: "exit",
    description: "Quit the application",
    action: ({ exit }) => exit(),
  },
];
