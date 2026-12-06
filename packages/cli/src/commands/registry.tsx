import { AgentDialog } from "../components/dialogs/agent-dialog";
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
