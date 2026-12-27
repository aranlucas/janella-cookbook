"use client";

import type { HTMLAttributes } from "react";
import type { BundledLanguage, BundledTheme, HighlighterGeneric, ThemedToken } from "shiki";

import { cn } from "@/lib/utils";
import { memo, useEffect, useMemo, useState } from "react";
import { createHighlighter } from "shiki";

// Shiki uses bitflags for font styles: 1=italic, 2=bold, 4=underline
const isItalic = (fontStyle: number | undefined) => fontStyle && fontStyle & 1;

const isBold = (fontStyle: number | undefined) => fontStyle && fontStyle & 2;

const isUnderline = (fontStyle: number | undefined) => fontStyle && fontStyle & 4;

// Transform tokens to include pre-computed keys to avoid noArrayIndexKey lint
interface KeyedToken {
  token: ThemedToken;
  key: string;
}

interface KeyedLine {
  tokens: KeyedToken[];
  key: string;
}

const addKeysToTokens = (lines: readonly (readonly ThemedToken[])[]): KeyedLine[] =>
  lines.map((line, lineIdx) => ({
    key: `line-${lineIdx}`,
    tokens: line.map((token, tokenIdx) => ({
      key: `line-${lineIdx}-${tokenIdx}`,
      token,
    })),
  }));

// Token rendering component
// Shiki emits the light colour inline and the dark colour as a CSS variable.
// We resolve both through `light-dark()` so the `color-scheme` set on the
// surrounding `<pre>` (see CodeBlockBody) selects the active theme.
interface TokenSpanProps {
  readonly token: ThemedToken;
}

const TokenSpan = ({ token }: Readonly<TokenSpanProps>) => {
  const {
    color,
    "background-color": backgroundColor,
    "--shiki-dark": darkColor,
    "--shiki-dark-bg": darkBackgroundColor,
    ...htmlStyle
  } = token.htmlStyle ?? {};

  const lightColor = color ?? token.color;
  const lightBackgroundColor = backgroundColor ?? token.bgColor;

  return (
    <span
      style={{
        ...htmlStyle,
        backgroundColor: darkBackgroundColor
          ? `light-dark(${lightBackgroundColor ?? "transparent"}, ${darkBackgroundColor})`
          : lightBackgroundColor,
        color: darkColor ? `light-dark(${lightColor ?? "currentColor"}, ${darkColor})` : lightColor,
        fontStyle: isItalic(token.fontStyle) ? "italic" : undefined,
        fontWeight: isBold(token.fontStyle) ? "bold" : undefined,
        textDecoration: isUnderline(token.fontStyle) ? "underline" : undefined,
      }}
    >
      {token.content}
    </span>
  );
};

// Line rendering component
interface LineSpanProps {
  readonly keyedLine: KeyedLine;
}

const LineSpan = ({ keyedLine }: Readonly<LineSpanProps>) => (
  <span className="block">
    {keyedLine.tokens.length === 0
      ? "\n"
      : keyedLine.tokens.map(({ token, key }) => <TokenSpan key={key} token={token} />)}
  </span>
);

// Types
type CodeBlockProps = HTMLAttributes<HTMLDivElement> & {
  readonly code: string;
  readonly language: BundledLanguage;
};

interface TokenizedCode {
  tokens: ThemedToken[][];
  fg: string;
  bg: string;
}

// Highlighter cache (singleton per language)
const highlighterCache = new Map<
  string,
  Promise<HighlighterGeneric<BundledLanguage, BundledTheme>>
>();

// Token cache
const tokensCache = new Map<string, TokenizedCode>();

// Subscribers for async token updates
const subscribers = new Map<string, Set<(result: Readonly<TokenizedCode>) => void>>();

// The whole text is the key. A shortened key (length plus both ends) made two different results
// share one cached rendering.
const getTokensCacheKey = (code: string, language: BundledLanguage) => `${language}:${code}`;

const getHighlighter = (
  language: BundledLanguage,
): Promise<HighlighterGeneric<BundledLanguage, BundledTheme>> => {
  const cached = highlighterCache.get(language);

  if (cached) {
    return cached;
  }

  const highlighterPromise = createHighlighter({
    langs: [language],
    themes: ["github-light", "github-dark"],
  });

  highlighterCache.set(language, highlighterPromise);

  return highlighterPromise;
};

// Create raw tokens for immediate display while highlighting loads
const createRawTokens = (code: string): TokenizedCode => ({
  bg: "transparent",
  fg: "inherit",
  tokens: code.split("\n").map((line) =>
    line === ""
      ? []
      : [
          // SAFETY: Shiki's ThemedToken accepts a color and source line for unhighlighted fallback text.
          {
            color: "inherit",
            content: line,
          } as ThemedToken,
        ],
  ),
});

// Synchronous highlight with callback for async results
const highlightCode = (
  code: string,
  language: BundledLanguage,
  callback?: (result: Readonly<TokenizedCode>) => void,
): TokenizedCode | null => {
  const tokensCacheKey = getTokensCacheKey(code, language);

  // Return cached result if available
  const cached = tokensCache.get(tokensCacheKey);

  if (cached) {
    return cached;
  }

  // Subscribe callback if provided
  if (callback) {
    if (!subscribers.has(tokensCacheKey)) {
      subscribers.set(tokensCacheKey, new Set());
    }

    subscribers.get(tokensCacheKey)?.add(callback);
  }

  // Start highlighting in background - fire-and-forget async pattern
  getHighlighter(language)
    .then((highlighter) => {
      const availableLangs = highlighter.getLoadedLanguages();
      const langToUse = availableLangs.includes(language) ? language : "text";

      const result = highlighter.codeToTokens(code, {
        lang: langToUse,
        themes: {
          dark: "github-dark",
          light: "github-light",
        },
      });

      const tokenized: TokenizedCode = {
        bg: result.bg ?? "transparent",
        fg: result.fg ?? "inherit",
        tokens: result.tokens,
      };

      // Cache the result
      tokensCache.set(tokensCacheKey, tokenized);

      // Notify all subscribers
      const subs = subscribers.get(tokensCacheKey);

      if (subs) {
        for (const sub of subs) {
          sub(tokenized);
        }

        subscribers.delete(tokensCacheKey);
      }

      return tokenized;
    })
    .catch((error) => {
      console.error("Failed to highlight code:", error);
      subscribers.delete(tokensCacheKey);
    });

  return null;
};

// Reads a single declaration out of a shiki-generated style string such as
// `"#fff;--shiki-dark-bg:#24292e"`.
const shikiStyleValue = (style: string, property: string): string | undefined =>
  style
    .split(";")
    .map((declaration) => declaration.split(":"))
    .find(([name]) => name?.trim() === property)?.[1]
    ?.trim();

interface CodeBlockBodyProps {
  readonly tokenized: TokenizedCode;
  readonly className?: string;
}

const CodeBlockBody = memo(
  ({ tokenized, className }: Readonly<CodeBlockBodyProps>) => {
    const preStyle = useMemo(() => {
      const darkBackgroundColor = shikiStyleValue(tokenized.bg, "--shiki-dark-bg");
      const darkColor = shikiStyleValue(tokenized.fg, "--shiki-dark");

      return {
        backgroundColor: darkBackgroundColor
          ? `light-dark(transparent, ${darkBackgroundColor})`
          : tokenized.bg,
        color: darkColor ? `light-dark(currentColor, ${darkColor})` : tokenized.fg,
      };
    }, [tokenized.bg, tokenized.fg]);

    const keyedLines = useMemo(() => addKeysToTokens(tokenized.tokens), [tokenized.tokens]);

    return (
      <pre
        className={cn("m-0 p-4 text-sm scheme-light dark:scheme-dark", className)}
        style={preStyle}
      >
        <code className="font-mono text-sm">
          {keyedLines.map((keyedLine) => (
            <LineSpan key={keyedLine.key} keyedLine={keyedLine} />
          ))}
        </code>
      </pre>
    );
  },
  (prevProps, nextProps) =>
    prevProps.tokenized === nextProps.tokenized && prevProps.className === nextProps.className,
);

CodeBlockBody.displayName = "CodeBlockBody";

type CodeBlockContainerProps = HTMLAttributes<HTMLDivElement> & {
  readonly language: string;
};

export const CodeBlockContainer = ({
  className,
  language,
  style,
  ...props
}: CodeBlockContainerProps) => (
  <div
    className={cn(
      "group relative w-full overflow-hidden rounded-md border bg-background text-foreground",
      className,
    )}
    data-language={language}
    style={{
      containIntrinsicSize: "auto 200px",
      contentVisibility: "auto",
      ...style,
    }}
    {...props}
  />
);

interface CodeBlockContentProps {
  readonly code: string;
  readonly language: BundledLanguage;
}

export const CodeBlockContent = ({ code, language }: CodeBlockContentProps) => {
  // Memoized raw tokens for immediate display
  const rawTokens = useMemo(() => createRawTokens(code), [code]);

  const [tokenizedState, setTokenizedState] = useState(() => ({
    code,
    language,
    tokens: highlightCode(code, language) ?? rawTokens,
  }));

  const tokenized =
    tokenizedState.code === code && tokenizedState.language === language
      ? tokenizedState.tokens
      : rawTokens;

  useEffect(() => {
    let cancelled = false;

    // Subscribe to async highlighting result
    highlightCode(code, language, (result) => {
      if (!cancelled) {
        setTokenizedState({ code, language, tokens: result });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [code, language, rawTokens]);

  return (
    <div className="relative overflow-auto">
      <CodeBlockBody tokenized={tokenized} />
    </div>
  );
};

export const CodeBlock = ({ code, language, className, children, ...props }: CodeBlockProps) => (
  <CodeBlockContainer className={className} language={language} {...props}>
    {children}
    <CodeBlockContent code={code} language={language} />
  </CodeBlockContainer>
);
