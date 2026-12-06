/** Palette values every theme must define. */
export type ThemePalette = {
  primary: string;
  planMode: string;
  selection: string;
  thinking: string;
  success: string;
  error: string;
  info: string;
  background: string;
  surface: string;
  dialogSurface: string;
  thinkingBorder: string;
  dimSeparator: string;
};

/** Text colors shared by every theme unless a theme overrides them. */
export type ThemeTextColors = {
  /** Default foreground for body text. */
  text: string;
  /** Secondary text such as descriptions. */
  textMuted: string;
  /** Foreground drawn on top of `selection`. */
  selectionText: string;
};

export type ThemeColors = ThemePalette & ThemeTextColors;

export type Theme = {
  readonly name: string;
  readonly colors: ThemeColors;
};

export const DEFAULT_TEXT_COLORS: ThemeTextColors = {
  text: "#E1E1E1",
  textMuted: "#8A8A8A",
  selectionText: "#000000",
};

export function defineTheme(
  name: string,
  colors: ThemePalette & Partial<ThemeTextColors>,
): Theme {
  return { name, colors: { ...DEFAULT_TEXT_COLORS, ...colors } };
}
