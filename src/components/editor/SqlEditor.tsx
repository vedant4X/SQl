"use client";

import React, { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { format as formatSql } from "sql-formatter";
import { Play, Send, Sparkles, RotateCcw, Code, AlertCircle } from "lucide-react";

// Dynamically import Monaco Editor without SSR
const MonacoEditor = dynamic(
  () => import("@monaco-editor/react").then((mod) => mod.default),
  { ssr: false }
);

interface SqlEditorProps {
  value: string;
  onChange: (val: string) => void;
  onRun: () => void;
  onSubmit: () => void;
  onReset: () => void;
  isRunning?: boolean;
  isSubmitting?: boolean;
  starterQuery?: string;
  theme?: "dark" | "light" | string;
}

export function SqlEditor({
  value,
  onChange,
  onRun,
  onSubmit,
  onReset,
  isRunning = false,
  isSubmitting = false,
  theme = "dark",
}: SqlEditorProps) {
  const [useMonaco, setUseMonaco] = useState(true);
  const [monacoLoaded, setMonacoLoaded] = useState(false);
  const [monacoError, setMonacoError] = useState(false);
  const editorRef = useRef<unknown>(null);

  // Fallback timer: if Monaco fails to mount within 4 seconds, fall back to plain textarea
  useEffect(() => {
    if (!useMonaco) return;
    const timer = setTimeout(() => {
      if (!monacoLoaded) {
        setMonacoError(true);
        setUseMonaco(false);
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, [monacoLoaded, useMonaco]);

  const handleFormat = () => {
    try {
      const formatted = formatSql(value, { language: "mysql", tabWidth: 2 });
      onChange(formatted);
    } catch {
      // formatting error on invalid sql, keep as is
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (e.shiftKey) {
        if (!isSubmitting) onSubmit();
      } else {
        if (!isRunning) onRun();
      }
    }
  };

  const monacoThemeName = theme === "light" ? "vs" : "vs-dark";

  return (
    <div className="flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Editor Header / Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-surface-muted border-b border-border text-sm">
        <div className="flex items-center gap-2 font-mono text-xs text-foreground/70">
          <Code className="w-4 h-4 text-primary-500" />
          <span>MySQL 8.4 Editor</span>
          {monacoError && (
            <span className="flex items-center gap-1 text-[11px] text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded">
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
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-foreground/80 hover:text-foreground hover:bg-surface border border-transparent hover:border-border transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-primary-500" />
            <span className="hidden sm:inline">Format</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            title="Reset to starter query"
            className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg text-foreground/80 hover:text-foreground hover:bg-surface border border-transparent hover:border-border transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setUseMonaco(!useMonaco)}
            title="Toggle between Monaco and Plain Editor"
            className="px-2 py-1 text-xs text-foreground/60 hover:text-foreground rounded transition-colors"
          >
            {useMonaco ? "Plain Mode" : "Monaco Mode"}
          </button>
        </div>
      </div>

      {/* Editor Body */}
      <div className="relative flex-1 min-h-[220px]">
        {useMonaco && !monacoError ? (
          <MonacoEditor
            height="100%"
            language="sql"
            value={value}
            theme={monacoThemeName}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              fontFamily: "var(--font-mono), monospace",
              lineNumbers: "on",
              automaticLayout: true,
              scrollBeyondLastLine: false,
              wordWrap: "on",
              tabSize: 2,
            }}
            onChange={(val) => onChange(val || "")}
            onMount={(editor, monaco) => {
              setMonacoLoaded(true);
              editorRef.current = editor;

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
                  onSubmit();
                }
              );
            }}
          />
        ) : (
          <textarea
            aria-label="SQL Editor"
            data-testid="sql-fallback-textarea"
            className="w-full h-full p-4 font-mono text-sm bg-surface text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary-500"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write your MySQL query here..."
            spellCheck={false}
          />
        )}
      </div>

      {/* Editor Action Footer */}
      <div className="flex items-center justify-between px-3 py-2.5 bg-surface-muted border-t border-border">
        <div className="text-xs text-foreground/50 hidden md:block">
          <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] mr-1">
            Ctrl+Enter
          </kbd>
          to Run
          <span className="mx-2">•</span>
          <kbd className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] mr-1">
            Ctrl+Shift+Enter
          </kbd>
          to Submit
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            data-testid="run-query-btn"
            disabled={isRunning || isSubmitting}
            onClick={onRun}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-surface border border-border text-foreground hover:bg-surface-muted hover:border-primary-500/50 disabled:opacity-50 transition-all shadow-sm"
          >
            <Play className={`w-4 h-4 text-emerald-400 ${isRunning ? "animate-spin" : ""}`} />
            <span>{isRunning ? "Running..." : "Run (Sample)"}</span>
          </button>

          <button
            type="button"
            data-testid="submit-query-btn"
            disabled={isRunning || isSubmitting}
            onClick={onSubmit}
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-primary-500 text-primary-foreground hover:bg-primary-600 disabled:opacity-50 transition-all shadow-sm"
          >
            <Send className={`w-4 h-4 ${isSubmitting ? "animate-pulse" : ""}`} />
            <span>{isSubmitting ? "Submitting..." : "Submit"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
