import { useTheme } from "../providers";
import { useSyntaxStyle } from "./ui/use-syntax-style";

type MarkdownProps = {
  content: string;
  /** More text is still streaming in. */
  streaming?: boolean;
};

/** Agent text as rendered markdown: headings, lists, code with highlighting. */
export function Markdown({ content, streaming = false }: MarkdownProps) {
  const { colors } = useTheme();
  const syntaxStyle = useSyntaxStyle();
  return (
    <markdown
      content={content}
      syntaxStyle={syntaxStyle}
      fg={colors.text}
      conceal
      streaming={streaming}
      width="100%"
    />
  );
}
