import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import type { PreferencesStore } from "../lib/preferences";
import {
  DEFAULT_THEME,
  findTheme,
  type Theme,
  type ThemeColors,
} from "../theme";

export type ThemeContextValue = {
  colors: ThemeColors;
  currentTheme: Theme;
  /** Apply a theme and remember it for future sessions. */
  setTheme: (theme: Theme) => void;
  /** Apply a theme for this session only (e.g. live preview in a picker). */
  previewTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

type ThemeProviderProps = {
  children: ReactNode;
  preferences: PreferencesStore;
};

export function ThemeProvider({ children, preferences }: ThemeProviderProps) {
  // Lazy initialiser: read preferences once, not on every render.
  const [currentTheme, setCurrentTheme] = useState<Theme>(
    () => findTheme(preferences.load().themeName) ?? DEFAULT_THEME,
  );

  const setTheme = useCallback(
    (theme: Theme) => {
      setCurrentTheme(theme);
      preferences.update({ themeName: theme.name });
    },
    [preferences],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      colors: currentTheme.colors,
      currentTheme,
      setTheme,
      previewTheme: setCurrentTheme,
    }),
    [currentTheme, setTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return value;
}
