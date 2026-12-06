import { Fragment } from "react";
import { useTheme } from "../../providers";

export type KeyHint = {
  /** Key or chord, e.g. `enter` or `shift+enter`. */
  keys: string;
  label: string;
};

type KeyHintsProps = {
  hints: readonly KeyHint[];
};

/** One muted line of `key label` pairs, keys emphasised. */
export function KeyHints({ hints }: KeyHintsProps) {
  const { colors } = useTheme();

  return (
    <text selectable={false} fg={colors.textMuted}>
      {hints.map((hint, i) => (
        <Fragment key={hint.keys}>
          {i > 0 && <span fg={colors.dimSeparator}>{"  ·  "}</span>}
          <span fg={colors.text}>{hint.keys}</span> {hint.label}
        </Fragment>
      ))}
    </text>
  );
}
