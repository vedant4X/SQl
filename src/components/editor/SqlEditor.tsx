"use client";

import React, { useState, useEffect } from "react";
import { Play, Send, Sparkles, RotateCcw, Code, AlertCircle } from "lucide-react";

type MonacoEditorComponent = typeof import("./MonacoClient").default;

interface SqlEditorProps {
  value: string;
  onChange: (val: string) => void;
  onRun: () => void;
  onSubmit?: () => void;
  onReset: () => void;
  isRunning?: boolean;
  isSubmitting?: boolean;
  starterQuery?: string;
  theme?: "dark" | "light" | string;
  showSubmit?: boolean;
  runLabel?: string;
}

export function SqlEditor({
  value,
  onChange,
  onRun,
  onSubmit,
  onReset,
  isRunning = false,
  isSubmitting = false,
  theme,
  showSubmit = true,
  runLabel = "Run (Sample)",
}: SqlEditorProps) {
  const [useMonaco, setUseMonaco] = useState(true);
  const [MonacoEditor, setMonacoEditor] = useState<MonacoEditorComponent | null>(null);
  const [monacoError, setMonacoError] = useState(false);
  const [resolvedTheme, setResolvedTheme] = useState<"dark" | "light">(
    theme === "light" ? "light" : "dark"
  );

  useEffect(() => {
    if (theme) {
      setResolvedTheme(theme === "light" ? "light" : "dark");
      return;
    }
    const readDocTheme = () => {
      const current = document.documentElement.dataset.theme;
      if (current === "light" || current === "dark") {
        setResolvedTheme(current);
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        setResolvedTheme(prefersDark ? "dark" : "light");
      }
    };
    readDocTheme();
    const observer = new MutationObserver(readDocTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", readDocTheme);
    return () => {
      observer.disconnect();
      mq.removeEventListener("change", readDocTheme);
    };
  }, [theme]);
  useEffect(() => {
    if (!useMonaco || MonacoEditor) return;

    let active = true;
    import("./MonacoClient")
      .then(({ default: Editor }) => {
        if (active) setMonacoEditor(() => Editor);
      })
      .catch(() => {
        if (!active) return;
        setMonacoError(true);
        setUseMonaco(false);
      });

    return () => {
      active = false;
    };
  }, [MonacoEditor, useMonaco]);

  const handleFormat = async () => {
    try {
      const { format } = await import("sql-formatter");
      const formatted = format(value, { language: "mysql", tabWidth: 2 });
      onChange(formatted);
    } catch {
      // formatting error on invalid sql, keep as is
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) {
        if (showSubmit && !isSubmitting) onSubmit?.();
      } else {
        if (!isRunning) onRun();
      }
    }
  };

  const monacoThemeName = resolvedTheme === "light" ? "quro-light" : "quro-dark";

  return (
    <div className="flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Editor Header / Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-raised border-b border-border text-sm">
        <div className="flex items-center gap-2 font-mono text-xs text-text-muted">
          <Code className="w-4 h-4 text-accent-ink" />
          <span>MySQL 8.4 Editor</span>
          {monacoError && (
            <span className="flex items-center gap-1 text-[11px] text-accent-ink bg-surface border border-accent/30 px-2 py-0.5 rounded">
              <AlertCircle className="w-3 h-3" />
              Plain editor active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleFormat}
            title="Format SQL (Indent & Style)"
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-text-muted hover:text-text hover:bg-surface border border-transparent hover:border-border transition-colors focus-ring"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent-ink" />
            <span className="hidden sm:inline">Format</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Reset to starter query"
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-text-muted hover:text-text hover:bg-surface border border-transparent hover:border-border transition-colors focus-ring"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const nextUseMonaco = !useMonaco;
              if (nextUseMonaco) setMonacoError(false);
              setUseMonaco(nextUseMonaco);
            }}
            title="Toggle between Monaco and Plain Editor"
            className="px-2 py-1 text-xs text-text-muted hover:text-text rounded transition-colors focus-ring"
          >
            {useMonaco && !monacoError ? "Plain Mode" : "Monaco Mode"}
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="relative flex-1 min-h-[220px]">
        {useMonaco && !MonacoEditor ? (
          <div
            role="status"
            className="w-full h-full flex items-center justify-center bg-bg text-text-muted text-xs font-mono"
          >
            Loading SQL editor...
          </div>
        ) : useMonaco && MonacoEditor ? (
          <MonacoEditor
            height="100%"
            language="sql"
            value={value}
            theme={monacoThemeName}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              fontFamily: "var(--font-jetbrains-mono), monospace",
              lineNumbers: "on",
              automaticLayout: true,
              scrollBeyondLastLine: false,
              wordWrap: "on",
              tabSize: 2,
            }}
            onChange={(val) => onChange(val || "")}
            onMount={(editor, monaco) => {
              // Bind Monaco keyboard shortcuts: Ctrl/Cmd+Enter and Ctrl/Cmd+Shift+Enter
              editor.addCommand(
                monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
                () => {
                  onRun();
                }
              );
              editor.addCommand(
                monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
                () => {
                  onSubmit?.();
                }
              );
            }}
          />
        ) : (
          <textarea
            aria-label="SQL Editor"
            data-testid="sql-fallback-textarea"
            className="w-full h-full p-4 font-mono text-sm bg-bg text-text resize-none focus:outline-none focus-ring"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write your MySQL query here..."
            spellCheck={false}
          />
        )}
      </div>

      {/* Editor Action Footer */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-surface-raised border-t border-border">
        <div className="text-xs text-text-muted hidden md:block">
          <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] mr-1">
            Ctrl+Enter
          </kbd>
          to Run
          {showSubmit && (
            <>
              <span className="mx-2">•</span>
              <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] mr-1">
                Ctrl+Shift+Enter
              </kbd>
              to Submit
            </>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            data-testid="run-query-btn"
            disabled={isRunning || isSubmitting}
            onClick={onRun}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-surface border border-border text-text hover:bg-surface-raised hover:border-accent/50 disabled:opacity-50 transition-all shadow-sm focus-ring"
          >
            <Play className={`w-4 h-4 text-accent-ink ${isRunning ? "animate-spin" : ""}`} />
            <span>{isRunning ? "Running..." : runLabel}</span>
          </button>

          {showSubmit && onSubmit && (
            <button
              type="button"
              data-testid="submit-query-btn"
              disabled={isRunning || isSubmitting}
              onClick={onSubmit}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-accent text-on-accent hover:opacity-90 disabled:opacity-50 transition-all shadow-sm focus-ring"
            >
              <Send className={`w-4 h-4 ${isSubmitting ? "animate-pulse" : ""}`} />
              <span>{isSubmitting ? "Submitting..." : "Submit"}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
