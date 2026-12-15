"use client";

import { Check, Clipboard } from "lucide-react";
import * as React from "react";
import {
  Prism as SyntaxHighlighter,
  type SyntaxHighlighterProps,
} from "react-syntax-highlighter";
import {
  oneDark,
  oneLight,
} from "react-syntax-highlighter/dist/esm/styles/prism";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const THEMES = [
  { name: "light", style: oneLight, className: "dark:hidden" },
  { name: "dark", style: oneDark, className: "hidden dark:block" },
];

interface CodeBlockImplProps extends React.ComponentProps<"div"> {
  code: string;
  language?: string;
  isCommand?: boolean;
}

function CodeBlockImpl({
  code,
  language = "typescript",
  isCommand,
  className,
  style,
  ...props
}: CodeBlockImplProps) {
  const [isCopied, setIsCopied] = React.useState(false);

  async function onCopy() {
    await navigator.clipboard.writeText(code);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  }

  const composedStyle = React.useMemo<
    SyntaxHighlighterProps["customStyle"]
  >(() => {
    return {
      margin: 0,
      borderRadius: "0.5rem",
      fontFamily: "var(--font-mono)",
      fontSize: "0.875rem",
      backgroundColor: "var(--canvas)",
      color: "var(--canvas-foreground)",
      ...style,
    };
  }, [style]);

  const codeTagProps = React.useMemo<
    SyntaxHighlighterProps["codeTagProps"]
  >(() => {
    return {
      style: {
        background: "transparent",
        fontFamily: "inherit",
      },
    };
  }, []);

  return (
    <div
      className={cn("group", !isCommand && "relative", className)}
      {...props}
    >
      <div className={cn(!isCommand && "sticky top-0")}>
        <Button
          aria-label={isCopied ? "Copied" : "Copy code"}
          variant="secondary"
          size="icon"
          className={cn(
            "absolute size-6 rounded border border-border/60 opacity-0 transition-[color,opacity] duration-200 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-secondary hover:text-foreground/80",
            isCommand ? "top-2 right-2" : "top-3 right-3",
          )}
          onClick={onCopy}
        >
          {isCopied ? (
            <Check className="size-3" />
          ) : (
            <Clipboard className="size-3" />
          )}
        </Button>
      </div>
      {THEMES.map(({ name, style: theme, className: themeClassName }) => (
        <div key={name} className={themeClassName}>
          <SyntaxHighlighter
            language={language}
            style={theme}
            customStyle={composedStyle}
            codeTagProps={codeTagProps}
          >
            {code}
          </SyntaxHighlighter>
        </div>
      ))}
    </div>
  );
}

export const CodeBlock = React.memo(CodeBlockImpl, (prev, next) => {
  return (
    prev.code === next.code &&
    prev.language === next.language &&
    prev.isCommand === next.isCommand &&
    prev.className === next.className &&
    prev.style === next.style
  );
});
