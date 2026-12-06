import { AgentDialog } from "../components/dialogs/agent-dialog";
import { EffortDialog } from "../components/dialogs/effort-dialog";
import { ModelDialog } from "../components/dialogs/model-dialog";
import { SessionsDialog } from "../components/dialogs/sessions-dialog";
import { ThemeDialog } from "../components/dialogs/theme-dialog";
import { clearAuth } from "../lib/auth";
import { performLogin } from "../lib/oauth";
import { openBillingPortal, openUpgradeCheckout } from "../lib/upgrade";
import type { Command } from "./types";

export const COMMANDS: readonly Command[] = [
  {
    name: "new",
    description: "Start a new conversation",
    action: ({ navigate, pathname, toast }) => {
      if (pathname === "/") {
        toast.show({ message: "Already in a new conversation" });
        return;
      }
      navigate("/");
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
    name: "effort",
    description: "Set how hard the model thinks",
    action: ({ dialog }) =>
      dialog.open({ title: "Select Effort", children: <EffortDialog /> }),
  },
  {
    name: "undo",
    description: "Undo the file changes of the last turn",
    action: async ({ session, toast }) => {
      if (!session) {
        toast.show({ message: "Nothing to undo outside a session" });
        return;
      }
      const restored = await session.undo();
      toast.show(
        restored.length === 0
          ? { message: "No file changes to undo" }
          : {
              variant: "success",
              message: `Restored ${restored.length} ${
                restored.length === 1 ? "file" : "files"
              }; commands the agent ran are not undone`,
            },
      );
    },
  },
  {
    name: "compact",
    description: "Summarize the conversation to free up context",
    action: async ({ session, toast }) => {
      if (!session) {
        toast.show({ message: "Start a conversation first" });
        return;
      }
      toast.show({ message: "Compacting conversation..." });
      await session.compact();
      toast.show({ variant: "success", message: "Conversation compacted" });
    },
  },
  {
    name: "sessions",
    description: "Browse past sessions",
    action: ({ dialog }) =>
      dialog.open({ title: "Sessions", children: <SessionsDialog /> }),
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
    action: async ({ toast }) => {
      toast.show({ message: "Opening browser to sign in..." });
      await performLogin();
      toast.show({ message: "Signed in", variant: "success" });
    },
  },
  {
    name: "logout",
    description: "Sign out of your account",
    action: ({ toast }) => {
      clearAuth();
      toast.show({ message: "Signed out", variant: "success" });
    },
  },
  {
    name: "upgrade",
    description: "Buy more credits",
    action: async ({ toast }) => {
      toast.show({ message: "Opening credits checkout..." });
      await openUpgradeCheckout();
      toast.show({ message: "Checkout opened in browser", variant: "success" });
    },
  },
  {
    name: "usage",
    description: "Open billing portal in your browser",
    action: async ({ toast }) => {
      toast.show({ message: "Opening billing portal..." });
      await openBillingPortal();
      toast.show({
        message: "Billing portal opened in browser",
        variant: "success",
      });
    },
  },
  {
    name: "exit",
    description: "Quit the application",
    action: ({ exit }) => exit(),
  },
];
