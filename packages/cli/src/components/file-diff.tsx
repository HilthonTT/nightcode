import { useTheme } from "../providers";
import { useSyntaxStyle } from "./ui/use-syntax-style";

const FILETYPES: Record<string, string> = {
  ts: "typescript",
  mts: "typescript",
  cts: "typescript",
  tsx: "typescriptreact",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  md: "markdown",
  zig: "zig",
};

/** The tree-sitter language for a path, if OpenTUI ships one. */
export function filetypeOf(path: string): string | undefined {
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  return FILETYPES[extension];
}

type FileDiffProps = {
  /** Unified diff text. */
  diff: string;
  path: string;
  /** Rows shown at most; the rest is cut off with a note. */
  maxRows?: number;
  /** What the diff sits on (default: the theme background). */
  background?: string;
};

/** A unified diff with line numbers and red/green rows. */
export function FileDiff({
  diff,
  path,
  maxRows = 24,
  background,
}: FileDiffProps) {
  const { colors } = useTheme();
  const base = background ?? colors.background;
  const syntaxStyle = useSyntaxStyle();
  // Header lines (---, +++, @@) do not take rows of their own.
  const rows = diff
    .split("\n")
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith("---") &&
        !line.startsWith("+++") &&
        !line.startsWith("@@") &&
        !line.startsWith("===") &&
        !line.startsWith("Index:") &&
        !line.startsWith("\\"),
    ).length;
  const height = Math.min(rows, maxRows);

  return (
    <box flexDirection="column" width="100%">
      <box height={height} overflow="hidden" width="100%">
        <diff
          diff={diff}
          view="unified"
          filetype={filetypeOf(path)}
          syntaxStyle={syntaxStyle}
          showLineNumbers
          fg={colors.text}
          lineNumberFg={colors.textMuted}
          addedBg={blend(colors.success, base)}
          removedBg={blend(colors.error, base)}
          contextBg={base}
          addedSignColor={colors.success}
          removedSignColor={colors.error}
          wrapMode="none"
          width="100%"
        />
      </box>
      {rows > height && (
        <text fg={colors.textMuted}>… {rows - height} more lines</text>
      )}
    </box>
  );
}

/** A dim tint of `color` over `background` (hex colors), for diff rows. */
export function blend(color: string, background: string, amount = 0.2) {
  const parse = (hex: string) => {
    const value = hex.replace("#", "");
    return [0, 2, 4].map((i) => Number.parseInt(value.slice(i, i + 2), 16));
  };
  const [r1, g1, b1] = parse(color);
  const [r2, g2, b2] = parse(background);
  const mix = (a = 0, b = 0) =>
    Math.round(a * amount + b * (1 - amount))
      .toString(16)
      .padStart(2, "0");
  return `#${mix(r1, r2)}${mix(g1, g2)}${mix(b1, b2)}`;
}
