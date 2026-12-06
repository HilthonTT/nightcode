import { useEffect, useRef } from "react";
import { useDialog, useTheme } from "../../providers";
import { THEMES, type Theme } from "../../theme";
import { DialogSearchList } from "../dialog-search-list";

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
      initialItem={originalTheme}
      onSelect={handleSelect}
      onHighlight={previewTheme}
      filterFn={(theme, query) =>
        theme.name.toLowerCase().includes(query.toLowerCase())
      }
      renderItem={(theme, isSelected) => (
        <text
          selectable={false}
          fg={isSelected ? colors.selectionText : colors.text}
        >
          {theme.name === originalTheme.name ? " • " : "   "}
          {theme.name}
        </text>
      )}
      getKey={(theme) => theme.name}
      placeholder="Search themes"
      emptyText="No matching themes"
    />
  );
}
