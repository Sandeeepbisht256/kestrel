import React, { useState } from 'react';
import { Check, Code2, Copy } from 'lucide-react';
import type { CodeLanguage } from '../types/kestrel.ts';

interface MarkdownContentProps {
  content: string;
  onOpenCode?: (code: string, language: CodeLanguage) => void;
}

function normalizeLanguage(raw: string): CodeLanguage {
  const lower = raw.trim().toLowerCase();
  if (lower === 'ts' || lower === 'tsx' || lower === 'typescript') return 'typescript';
  if (lower === 'js' || lower === 'jsx' || lower === 'javascript') return 'javascript';
  if (lower === 'py' || lower === 'python') return 'python';
  if (lower === 'html' || lower === 'htm') return 'html';
  if (lower === 'sql') return 'sql';
  if (lower === 'sh' || lower === 'bash' || lower === 'shell') return 'bash';
  return 'typescript';
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[13px] text-slate-900 dark:text-slate-100"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function CodeBlock({
  code,
  langRaw,
  onOpenCode,
}: {
  code: string;
  langRaw: string;
  onOpenCode?: (code: string, language: CodeLanguage) => void;
}) {
  const [copied, setCopied] = useState(false);
  const lang = normalizeLanguage(langRaw || 'typescript');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-2 text-xs text-slate-400">
        <span className="font-mono">{langRaw || 'code'}</span>
        <div className="flex items-center gap-2">
          {onOpenCode && (
            <button
              type="button"
              onClick={() => onOpenCode(code, lang)}
              className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-blue-400 hover:bg-slate-800 hover:text-blue-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" />
              Open in Code Studio
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed font-mono text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownContent({ content, onOpenCode }: MarkdownContentProps) {
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-slate-700 dark:text-slate-200">
      {segments.map((segment, index) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf('\n');
          const langRaw = firstNewline === -1 ? '' : inner.slice(0, firstNewline).trim();
          const code = firstNewline === -1 ? inner : inner.slice(firstNewline + 1).replace(/\n$/, '');
          return <CodeBlock key={index} code={code} langRaw={langRaw} onOpenCode={onOpenCode} />;
        }

        const blocks = segment.split(/\n{2,}/).filter((b) => b.trim().length > 0);
        return blocks.map((block, bIdx) => {
          const lines = block.split('\n');
          const isList = lines.every((l) => /^\s*([-*]|\d+\.)\s+/.test(l));

          if (isList) {
            return (
              <ul key={`${index}-${bIdx}`} className="space-y-1.5 pl-4 list-disc marker:text-slate-400">
                {lines.map((line, lIdx) => {
                  const cleaned = line.replace(/^\s*([-*]|\d+\.)\s+/, '');
                  return <li key={lIdx}>{renderInlineFormatting(cleaned)}</li>;
                })}
              </ul>
            );
          }

          return (
            <div key={`${index}-${bIdx}`} className="space-y-1.5">
              {lines.map((line, lIdx) => {
                if (line.startsWith('### ')) {
                  return (
                    <h4
                      key={lIdx}
                      className="pt-1 font-display text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      {renderInlineFormatting(line.slice(4))}
                    </h4>
                  );
                }
                if (line.startsWith('## ')) {
                  return (
                    <h3
                      key={lIdx}
                      className="pt-1 font-display text-base font-semibold text-slate-900 dark:text-white"
                    >
                      {renderInlineFormatting(line.slice(3))}
                    </h3>
                  );
                }
                return <p key={lIdx}>{renderInlineFormatting(line)}</p>;
              })}
            </div>
          );
        });
      })}
    </div>
  );
}
