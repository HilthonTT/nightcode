import type { BorderCharacters } from "@opentui/core";

export const EmptyBorder: BorderCharacters = {
  topLeft: "",
  bottomLeft: "",
  vertical: "",
  topRight: "",
  bottomRight: "",
  horizontal: " ",
  bottomT: "",
  topT: "",
  cross: "",
  leftT: "",
  rightT: "",
};

/** A single heavy vertical bar, used for accent edges. */
export const SplitBorderChars: BorderCharacters = {
  ...EmptyBorder,
  vertical: "┃",
};

/** Accent bar that tapers at the bottom, used beside the prompt. */
export const PromptBorderChars: BorderCharacters = {
  ...SplitBorderChars,
  bottomLeft: "╹",
};

/** A thin vertical rule, used beside reasoning and tool activity. */
export const ThinBorderChars: BorderCharacters = {
  ...EmptyBorder,
  vertical: "│",
};
