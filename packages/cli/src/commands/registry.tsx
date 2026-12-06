import { AgentDialog } from "../components/dialogs/agent-dialog";
import { ModelDialog } from "../components/dialogs/model-dialog";
import { ThemeDialog } from "../components/dialogs/theme-dialog";
import type { Command } from "./types";

export const COMMANDS: readonly Command[] = [
  {
    name: "new",
    description: "Start a new conversation",
    action: ({ session, toast }) => {
      if (session.messages.length === 0) {
        toast.show({ message: "Already in a new conversation" });
        return;
      }
      session.clear();
      toast.show({ message: "Started a new conversation", variant: "success" });
    },
  },
  {
    name: "agents",
    description: "Switch agent mode (also: tab)",
    action: ({ dialog }) =>
      dialog.open({ title: "Select Agent", children: <AgentDialog /> }),
  },
  {
    name: "models",
    description: "Select AI model for generation",
    action: ({ dialog }) =>
      dialog.open({ title: "Select Model", children: <ModelDialog /> }),
  },
  {
    name: "sessions",
    description: "Browse past sessions",
    action: ({ toast }) =>
      toast.show({ message: "Session history is not available yet" }),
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
