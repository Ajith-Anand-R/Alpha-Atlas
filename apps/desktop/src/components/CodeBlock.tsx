import * as Dialog from "@radix-ui/react-dialog";
import { Check, Copy, Maximize2, X } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "../lib/api";

const JAVA_KEYWORDS = new Set([
  "public", "private", "protected", "class", "interface", "extends", "implements",
  "static", "final", "void", "return", "if", "else", "for", "while", "do",
  "break", "continue", "new", "true", "false", "null", "this", "super",
  "int", "long", "double", "float", "boolean", "char", "byte", "short",
]);

const JAVA_TYPES = new Set([
  "String", "Integer", "Long", "Double", "Boolean", "Character", "Object",
  "Arrays", "ArrayDeque", "HashMap", "HashSet", "Map", "Set", "List", "Deque",
  "Queue", "PriorityQueue", "Math", "TreeNode", "ListNode", "TrieNode",
  "Comparator", "StringBuilder",
]);

const TOKEN_RE = /(\/\/.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\b\d+\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

function highlightJavaLine(line: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  TOKEN_RE.lastIndex = 0;

  while ((match = TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(line.slice(lastIdx, match.index));
    }
    const tok = match[0];
    let color: string | undefined;
    let fontStyle: "italic" | undefined;

    if (tok.startsWith("//")) {
      color = "var(--syn-comment)";
      fontStyle = "italic";
    } else if (tok.startsWith('"') || tok.startsWith("'")) {
      color = "var(--syn-string)";
    } else if (/^\d+$/.test(tok)) {
      color = "var(--syn-number)";
    } else if (JAVA_KEYWORDS.has(tok)) {
      color = "var(--syn-keyword)";
    } else if (JAVA_TYPES.has(tok)) {
      color = "var(--syn-type)";
    } else if (line[match.index + tok.length] === "(") {
      color = "var(--syn-fn)";
    }

    nodes.push(
      color ? (
        <span key={match.index} style={{ color, fontStyle }}>
          {tok}
        </span>
      ) : (
        tok
      )
    );
    lastIdx = match.index + tok.length;
  }

  if (lastIdx < line.length) {
    nodes.push(line.slice(lastIdx));
  }
  return nodes.length ? nodes : ["\u00a0"];
}

interface CodeBlockProps {
  code: string;
  label?: string;
  meta?: string;
  highlightLines?: number[];
  compact?: boolean;
  allowFullscreen?: boolean;
}

export function CodeBlock({
  code,
  label = "Java",
  meta,
  highlightLines = [],
  compact = false,
  allowFullscreen = true,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const lines = useMemo(() => code.replace(/\n$/, "").split("\n"), [code]);
  const activeSet = useMemo(() => new Set(highlightLines), [highlightLines]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const renderLines = (isFull: boolean) => (
    <div
      className={cn(
        "overflow-x-auto font-mono leading-[1.65]",
        isFull ? "text-[14px]" : compact ? "text-[12.5px]" : "text-[13px]"
      )}
      style={{ background: "var(--code-bg)", color: "var(--code-text)" }}
    >
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => {
            const lineNum = idx + 1;
            const active = activeSet.has(lineNum);
            return (
              <tr
                key={lineNum}
                style={{
                  background: active ? "var(--code-line-active)" : undefined,
                  boxShadow: active ? "inset 2px 0 0 var(--code-line-active-bar)" : undefined,
                }}
              >
                <td
                  className="num w-10 select-none px-3 py-[2px] text-right align-top text-[11.5px]"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-muted)",
                    background: active ? "transparent" : "var(--code-gutter)",
                    opacity: active ? 1 : 0.72,
                  }}
                >
                  {lineNum}
                </td>
                <td className="whitespace-pre px-4 py-[2px] align-top">
                  {highlightJavaLine(line)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <div className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
        <div
          className="flex items-center justify-between gap-2 px-3 py-2 text-[12px]"
          style={{
            background: "var(--code-gutter)",
            borderBottom: "1px solid var(--border-hairline)",
          }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-mono font-medium text-[var(--text-secondary)]">
              {label}
            </span>
            {meta && (
              <span className="num hidden truncate font-mono text-[11.5px] text-[var(--text-muted)] sm:inline">
                · {meta}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="btn-ghost h-7 gap-1 px-2 text-[11.5px]"
              aria-label="Copy code"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" style={{ color: "var(--success)" }} />
                  <span style={{ color: "var(--success)" }}>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy</span>
                </>
              )}
            </button>
            {allowFullscreen && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="btn-ghost h-7 w-7 p-0"
                aria-label="Expand code view"
                title="Expand code view"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        {renderLines(false)}
      </div>

      <Dialog.Root open={expanded} onOpenChange={setExpanded}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[var(--z-dialog)]" style={{ background: "var(--bg-overlay)" }} />
          <Dialog.Content className="surface-overlay fixed inset-4 z-[var(--z-dialog)] mx-auto flex max-w-4xl flex-col overflow-hidden rounded-[var(--radius-xl)] sm:inset-8">
            <div className="divider-b flex items-center justify-between px-4 py-3">
              <div>
                <Dialog.Title className="text-[14.5px] font-semibold text-[var(--text-primary)]">
                  {label}
                </Dialog.Title>
                {meta && <p className="num font-mono text-[12px] text-[var(--text-muted)]">{meta}</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => void handleCopy()} className="btn-secondary h-8 px-3 text-[12px]">
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <Dialog.Close asChild>
                  <button type="button" className="btn-ghost h-8 w-8 p-0" aria-label="Close">
                    <X className="h-4 w-4" />
                  </button>
                </Dialog.Close>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-auto">{renderLines(true)}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
