import { type StyleDefinitionInput, SyntaxStyle } from "@opentui/core";
import { useRenderer } from "@opentui/react";
import { useEffect, useMemo } from "react";
import { useTheme } from "../../providers";
import type { ThemeColors } from "../../theme";

/** Tree-sitter scopes (code and markdown) mapped onto the theme's colors. */
export function syntaxStyles(
  colors: ThemeColors,
): Record<string, StyleDefinitionInput> {
  return {
    default: { fg: colors.text },
    conceal: { fg: colors.textMuted },
    comment: { fg: colors.textMuted, italic: true },
    keyword: { fg: colors.planMode },
    "keyword.operator": { fg: colors.textMuted },
    string: { fg: colors.success },
    "string.special": { fg: colors.success },
    character: { fg: colors.success },
    number: { fg: colors.primary },
    boolean: { fg: colors.primary },
    constant: { fg: colors.primary },
    "constant.builtin": { fg: colors.primary },
    function: { fg: colors.info },
    "function.method": { fg: colors.info },
    "function.call": { fg: colors.info },
    "function.builtin": { fg: colors.info },
    constructor: { fg: colors.primary },
    type: { fg: colors.primary },
    "type.builtin": { fg: colors.primary },
    attribute: { fg: colors.planMode },
    module: { fg: colors.text },
    variable: { fg: colors.text },
    "variable.builtin": { fg: colors.planMode },
    "variable.parameter": { fg: colors.text },
    "variable.member": { fg: colors.text },
    property: { fg: colors.text },
    operator: { fg: colors.textMuted },
    punctuation: { fg: colors.textMuted },
    "punctuation.bracket": { fg: colors.textMuted },
    "punctuation.delimiter": { fg: colors.textMuted },
    "punctuation.special": { fg: colors.textMuted },
    "markup.heading": { fg: colors.primary, bold: true },
    "markup.heading.1": { fg: colors.primary, bold: true },
    "markup.heading.2": { fg: colors.primary, bold: true },
    "markup.heading.3": { fg: colors.primary, bold: true },
    "markup.heading.4": { fg: colors.primary, bold: true },
    "markup.heading.5": { fg: colors.primary, bold: true },
    "markup.heading.6": { fg: colors.primary, bold: true },
    "markup.strong": { bold: true },
    "markup.italic": { italic: true },
    "markup.strikethrough": { strikethrough: true },
    "markup.raw": { fg: colors.info },
    "markup.raw.block": { fg: colors.text },
    "markup.link": { fg: colors.info },
    "markup.link.label": { fg: colors.primary },
    "markup.link.url": { fg: colors.info, underline: true },
    "markup.list": { fg: colors.primary },
    "markup.list.checked": { fg: colors.success },
    "markup.list.unchecked": { fg: colors.textMuted },
    "markup.quote": { fg: colors.textMuted, italic: true },
  };
}

/** A SyntaxStyle for the current theme, rebuilt (and freed) on theme change. */
export function useSyntaxStyle(): SyntaxStyle {
  const renderer = useRenderer();
  const { colors } = useTheme();
  const style = useMemo(
    () => SyntaxStyle.fromStyles(syntaxStyles(colors), renderer.nativeScene),
    [colors, renderer],
  );
  useEffect(() => () => style.destroy(), [style]);
  return style;
}
