import { useEffect, useRef } from "react";
import { useDialog, useTheme } from "../../providers";
import { THEMES, type Theme } from "../../theme";
import { DialogSearchList } from "../dialog-search-list";

const matchesTheme = (theme: Theme, query: string) =>
  theme.name.toLowerCase().includes(query.toLowerCase());
const themeKey = (theme: Theme) => theme.name;

/**
 * Theme picker. Highlighting a theme previews it live; Enter/click keeps it,
 * and dismissing the dialog restores the theme that was active before.
 */
export function ThemeDialog() {
  const dialog = useDialog();
  const { colors, currentTheme, setTheme, previewTheme } = useTheme();
  const originalTheme = useRef(currentTheme).current;
  const confirmedRef = useRef(false);

  useEffect(
    () => () => {
      if (!confirmedRef.current) {
        previewTheme(originalTheme);
      }
    },
    [previewTheme, originalTheme],
  );

  const handleSelect = (theme: Theme) => {
    confirmedRef.current = true;
    setTheme(theme);
    dialog.close();
  };

  return (
    <DialogSearchList
      items={THEMES}
      initialKey={originalTheme.name}
      onSelect={handleSelect}
      onHighlight={previewTheme}
      filterFn={matchesTheme}
      renderItem={(theme, isSelected) => (
        <box flexDirection="row" width="100%" justifyContent="space-between">
          <text
            selectable={false}
            fg={isSelected ? colors.selectionText : colors.text}
          >
            {theme.name === originalTheme.name ? " • " : "   "}
            {theme.name}
          </text>
          <ThemeSwatch theme={theme} />
        </box>
      )}
      getKey={themeKey}
      placeholder="Search themes"
      emptyText="No matching themes"
    />
  );
}

const SWATCH_KEYS = ["primary", "selection", "success", "error"] as const;

/** A theme's key colors drawn on its own background. */
function ThemeSwatch({ theme }: { theme: Theme }) {
  const { background } = theme.colors;
  return (
    <text selectable={false} bg={background}>
      {SWATCH_KEYS.map((key) => (
        <span key={key} fg={theme.colors[key]} bg={background}>
          {" ●"}
        </span>
      ))}
      <span bg={background}> </span>
    </text>
  );
}
