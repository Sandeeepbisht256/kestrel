import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CodeLanguage, CodeSnippet } from '../types/kestrel.ts';

interface CodeStudioViewProps {
  snippets: CodeSnippet[];
  activeDraft: {
    id?: string;
    title: string;
    language: CodeLanguage;
    code: string;
    explanation?: string;
  };
  onChangeDraft: (draft: {
    id?: string;
    title: string;
    language: CodeLanguage;
    code: string;
    explanation?: string;
  }) => void;
  onSaveSnippet: (input: {
    id?: string;
    title: string;
    language: CodeLanguage;
    code: string;
    explanation?: string;
  }) => Promise<CodeSnippet>;
  onDeleteSnippet: (id: string) => Promise<void>;
}

const LANGUAGES: Array<{ value: CodeLanguage; label: string; ext: string }> = [
  { value: 'typescript', label: 'TypeScript', ext: 'ts' },
  { value: 'javascript', label: 'JavaScript', ext: 'js' },
  { value: 'python', label: 'Python', ext: 'py' },
  { value: 'html', label: 'HTML / CSS / JS', ext: 'html' },
  { value: 'sql', label: 'SQL', ext: 'sql' },
  { value: 'bash', label: 'Bash', ext: 'sh' },
];

export function CodeStudioView({
  snippets,
  activeDraft,
  onChangeDraft,
  onSaveSnippet,
  onDeleteSnippet,
}: CodeStudioViewProps) {
  const [aiPrompt, setAiPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<Array<{ level: string; text: string }>>([]);
  const [htmlPreviewDoc, setHtmlPreviewDoc] = useState<string | null>(null);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data && event.data.__kestrelSandbox === true) {
        if (event.data.type === 'done') return;
        setConsoleLogs((prev) => [
          ...prev,
          { level: String(event.data.level || 'log'), text: String(event.data.text || '') },
        ]);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim() || generating) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/assistant/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          language: activeDraft.language,
          existingCode: activeDraft.code.trim() ? activeDraft.code : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate code');
      }
      onChangeDraft({
        id: activeDraft.id,
        title: data.title || 'Generated Code',
        language: data.language || activeDraft.language,
        code: data.code || '',
        explanation: data.explanation || '',
      });
      setAiPrompt('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Code generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!activeDraft.title.trim() || saving) return;
    setSaving(true);
    try {
      const saved = await onSaveSnippet(activeDraft);
      onChangeDraft({
        id: saved.id,
        title: saved.title,
        language: saved.language,
        code: saved.code,
        explanation: saved.explanation,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleNewBlank = () => {
    setConsoleLogs([]);
    setHtmlPreviewDoc(null);
    onChangeDraft({
      title: 'Untitled Snippet',
      language: 'javascript',
      code: '',
      explanation: '',
    });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeDraft.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownload = () => {
    const ext = LANGUAGES.find((l) => l.value === activeDraft.language)?.ext || 'txt';
    const blob = new Blob([activeDraft.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDraft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunSandbox = () => {
    setErrorMsg(null);
    if (activeDraft.language === 'html') {
      setConsoleLogs([]);
      setHtmlPreviewDoc(activeDraft.code);
      return;
    }

    if (activeDraft.language === 'javascript') {
      setHtmlPreviewDoc(null);
      setConsoleLogs([]);
      const sandboxHtml = `<!doctype html><html><body><script>
        (function() {
          const send = (level, args) => {
            const text = args.map(a => {
              if (typeof a === 'object' && a !== null) {
                try { return JSON.stringify(a, null, 2); } catch { return String(a); }
              }
              return String(a);
            }).join(' ');
            parent.postMessage({ __kestrelSandbox: true, level, text }, '*');
          };
          console.log = (...a) => send('log', a);
          console.warn = (...a) => send('warn', a);
          console.error = (...a) => send('error', a);
          try {
            const fn = new Function(${JSON.stringify(activeDraft.code)});
            const ret = fn();
            if (ret !== undefined) send('result', ['Return:', ret]);
          } catch (err) {
            send('error', [err && err.stack ? err.stack : String(err)]);
          }
        })();
      </script></body></html>`;
      setHtmlPreviewDoc(sandboxHtml);
      return;
    }

    setConsoleLogs([
      {
        level: 'warn',
        text: `Direct browser execution is available for JavaScript and HTML/CSS/JS. For ${activeDraft.language}, use Copy or Download to run locally, or ask Kestrel below to convert or explain it.`,
      },
    ]);
    setHtmlPreviewDoc(null);
  };

  const lineCount = activeDraft.code ? activeDraft.code.split('\n').length : 1;

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-12 overflow-hidden">
      {/* Left Snippet Library */}
      <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F141F] flex flex-col max-h-60 lg:max-h-full overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
          <h2 className="font-display text-xs font-semibold text-slate-700 dark:text-slate-200">
            Saved Snippets ({snippets.length})
          </h2>
          <button
            type="button"
            onClick={handleNewBlank}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
          {snippets.length === 0 ? (
            <div className="p-4 text-xs text-slate-500">No saved snippets yet.</div>
          ) : (
            snippets.map((snp) => {
              const selected = activeDraft.id === snp.id;
              return (
                <div
                  key={snp.id}
                  className={`flex items-center justify-between gap-2 px-4 py-3 transition-colors ${
                    selected
                      ? 'bg-blue-50 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleLogs([]);
                      setHtmlPreviewDoc(null);
                      onChangeDraft({
                        id: snp.id,
                        title: snp.title,
                        language: snp.language,
                        code: snp.code,
                        explanation: snp.explanation,
                      });
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {snp.title}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono">
                      <span>{snp.language}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{snp.code.split('\n').length}L</span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSnippet(snp.id)}
                    aria-label={`Delete ${snp.title}`}
                    className="rounded p-1.5 text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Editor & Runner */}
      <section className="lg:col-span-9 flex flex-col h-full min-h-0 overflow-hidden bg-slate-50/50 dark:bg-[#0B0F17]">
        {/* AI Code Generation Bar */}
        <form
          onSubmit={handleGenerate}
          className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-4 space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder={
                activeDraft.code.trim()
                  ? 'Ask Kestrel to modify, debug, optimize, or convert the current code...'
                  : 'Describe what you want Kestrel to code (e.g. REST API rate limiter, interactive HTML timer)...'
              }
              className="h-10 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
            <select
              value={activeDraft.language}
              onChange={(e) =>
                onChangeDraft({ ...activeDraft, language: e.target.value as CodeLanguage })
              }
              aria-label="Select programming language"
              className="h-10 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 focus:border-blue-500 focus:outline-none"
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!aiPrompt.trim() || generating}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{generating ? 'Writing Code...' : 'Generate Code'}</span>
            </button>
          </div>
          {errorMsg && (
            <div className="rounded-md border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}
        </form>

        {/* Snippet Header & Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141F] px-4 py-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Code2 className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={activeDraft.title}
              onChange={(e) => onChangeDraft({ ...activeDraft, title: e.target.value })}
              aria-label="Snippet title"
              className="w-full max-w-sm rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-blue-500 bg-transparent px-2 py-1 text-sm font-medium text-slate-900 dark:text-white focus:outline-none"
            />
            <span className="hidden sm:inline font-mono text-xs text-slate-400 tabular-nums shrink-0">
              {lineCount} lines
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(activeDraft.language === 'javascript' || activeDraft.language === 'html') && (
              <button
                type="button"
                onClick={handleRunSandbox}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{activeDraft.language === 'html' ? 'Preview' : 'Run JS'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>
          </div>
        </div>

        {/* Code Editor + Output Split */}
        <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 min-h-0 overflow-hidden">
          <div
            className={`${
              htmlPreviewDoc || consoleLogs.length > 0 ? 'xl:col-span-7' : 'xl:col-span-12'
            } flex flex-col min-h-0 border-b xl:border-b-0 xl:border-r border-slate-200 dark:border-slate-800`}
          >
            {activeDraft.explanation && (
              <div className="border-b border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-[#111827]/70 px-4 py-2 text-xs text-slate-600 dark:text-slate-300">
                {activeDraft.explanation}
              </div>
            )}
            <textarea
              value={activeDraft.code}
              onChange={(e) => onChangeDraft({ ...activeDraft, code: e.target.value })}
              spellCheck={false}
              placeholder="Write or paste code here, or ask Kestrel above to generate code..."
              className="flex-1 w-full resize-none bg-slate-950 p-4 font-mono text-[13px] leading-relaxed text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          {(htmlPreviewDoc || consoleLogs.length > 0) && (
            <div className="xl:col-span-5 flex flex-col min-h-0 bg-white dark:bg-[#111827]">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>
                  {activeDraft.language === 'html' ? 'Live HTML Preview' : 'Sandbox Output'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHtmlPreviewDoc(null);
                    setConsoleLogs([]);
                  }}
                  className="text-xs font-normal text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>

              {activeDraft.language === 'html' && htmlPreviewDoc ? (
                <iframe
                  title="HTML Live Preview"
                  srcDoc={htmlPreviewDoc}
                  sandbox="allow-scripts"
                  className="flex-1 w-full bg-white"
                />
              ) : (
                <div className="flex-1 overflow-y-auto p-4 space-y-2 font-mono text-xs">
                  {htmlPreviewDoc && (
                    <iframe
                      title="JS Sandbox"
                      srcDoc={htmlPreviewDoc}
                      sandbox="allow-scripts"
                      className="hidden"
                    />
                  )}
                  {consoleLogs.length === 0 ? (
                    <div className="text-slate-400">Running script...</div>
                  ) : (
                    consoleLogs.map((entry, idx) => (
                      <div
                        key={idx}
                        className={`rounded border px-3 py-2 whitespace-pre-wrap ${
                          entry.level === 'error'
                            ? 'border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300'
                            : entry.level === 'warn'
                            ? 'border-amber-300 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F17] text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {entry.text}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
