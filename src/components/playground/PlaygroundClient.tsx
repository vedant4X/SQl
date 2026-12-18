"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  HardDrive,
  RotateCcw,
  Table as TableIcon,
  Terminal,
  X,
} from "lucide-react";
import { SqlEditor } from "@/components/editor/SqlEditor";
import { SchemaExplorer, type TableMeta } from "@/components/practice/SchemaExplorer";
import { GlassSurface } from "@/components/ui/glass-surface";
import {
  readLocalPlaygroundDraft,
  writeLocalPlaygroundDraft,
} from "@/lib/drafts";
import type { SandboxTableMeta, StatementOutcome } from "@/server/playground/runner";

export interface SandboxClientState {
  id: string;
  ownerType: "user" | "guest";
  tableCount: number;
  maxTables: number;
  storageBytesUsed: number;
  maxBytes: number;
  tables: SandboxTableMeta[];
}

interface PlaygroundClientProps {
  initialSandbox: SandboxClientState | null;
  initialQuotas: {
    maxBytes: number;
    maxTables: number;
  };
  initialDraft?: string | null;
  isAuthenticated?: boolean;
}

const STARTER_SQL = `-- Create tables and run experimental queries in your isolated sandbox
CREATE TABLE IF NOT EXISTS notes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  content VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO notes (content) VALUES ('Welcome to Quro Playground!');
SELECT * FROM notes;`;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function PlaygroundClient({
  initialSandbox,
  initialQuotas,
  initialDraft = null,
  isAuthenticated = false,
}: PlaygroundClientProps) {
  const [sql, setSql] = useState<string>(() => initialDraft ?? STARTER_SQL);
  const [sandbox, setSandbox] = useState<SandboxClientState | null>(initialSandbox);
  const [isRunning, setIsRunning] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<unknown[][]>([]);
  const [truncated, setTruncated] = useState(false);
  const [executionTimeMs, setExecutionTimeMs] = useState<number | null>(null);
  const [statementResults, setStatementResults] = useState<StatementOutcome[]>([]);

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore guest localStorage draft post-mount cleanly to prevent SSR hydration mismatches
  useEffect(() => {
    if (isAuthenticated) return;
    const localDraft = readLocalPlaygroundDraft();
    if (localDraft) {
      setSql(localDraft.text);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  // Close reset confirmation dialog on Escape
  useEffect(() => {
    if (!showResetConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isResetting) {
        setShowResetConfirm(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showResetConfirm, isResetting]);

  const persistDraft = useCallback(
    (nextSql: string) => {
      if (!isAuthenticated) {
        writeLocalPlaygroundDraft(nextSql);
        return;
      }

      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = setTimeout(() => {
        fetch("/api/playground/draft", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draftText: nextSql }),
        }).catch(() => {});
      }, 1500);
    },
    [isAuthenticated]
  );

  const handleSqlChange = (nextSql: string) => {
    setSql(nextSql);
    persistDraft(nextSql);
  };

  const handleResetEditorSql = () => {
    setSql(STARTER_SQL);
    persistDraft(STARTER_SQL);
  };

  const schemaTables: TableMeta[] = useMemo(() => {
    if (!sandbox) return [];
    return sandbox.tables.map((t) => ({
      name: t.name,
      columns: t.columns.map((c) => ({
        name: c.name,
        type: c.type,
        nullable: c.nullable,
        isPrimary: c.key === "PRI",
      })),
    }));
  }, [sandbox]);

  const tableCount = sandbox?.tableCount ?? 0;
  const maxTables = sandbox?.maxTables ?? initialQuotas.maxTables;
  const usedBytes = sandbox?.storageBytesUsed ?? 0;
  const maxBytes = sandbox?.maxBytes ?? initialQuotas.maxBytes;

  const handleRun = async () => {
    if (isRunning || isResetting) return;
    setIsRunning(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/playground/run", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sql }),
      });

      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message || "Failed to execute SQL statements.");
        setColumns([]);
        setRows([]);
        setStatementResults([]);
        setTruncated(false);
        return;
      }

      const data = json.data;
      setColumns(Array.isArray(data.columns) ? data.columns : []);
      setRows(Array.isArray(data.rows) ? data.rows : []);
      setTruncated(Boolean(data.truncated));
      setExecutionTimeMs(typeof data.executionTimeMs === "number" ? data.executionTimeMs : null);
      setStatementResults(Array.isArray(data.statementResults) ? data.statementResults : []);
      if (data.sandbox) {
        setSandbox(data.sandbox);
      }
      setStatusMessage(
        `${data.statementResults?.length || 1} statement(s) executed cleanly.`
      );
    } catch {
      setError("Network error communicating with playground server.");
    } finally {
      setIsRunning(false);
    }
  };

  const handlePreviewTable = async (
    tableName: string
  ): Promise<{ columns: string[]; rows: unknown[][] }> => {
    const escapedIdent = "`" + tableName.replace(/`/g, "``") + "`";
    const previewQuery = ["SELECT * FROM", escapedIdent, "LIMIT 10;"].join(" ");
    const res = await fetch("/api/playground/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sql: previewQuery }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      throw new Error(json?.error?.message || "Failed to preview sandbox table.");
    }
    if (json.data?.sandbox) {
      setSandbox(json.data.sandbox);
    }
    return {
      columns: Array.isArray(json.data?.columns) ? json.data.columns : [],
      rows: Array.isArray(json.data?.rows) ? json.data.rows : [],
    };
  };

  const handleConfirmResetSandbox = async () => {
    if (isRunning || isResetting) return;
    setIsResetting(true);
    setError(null);
    setStatusMessage(null);

    try {
      const res = await fetch("/api/playground/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message || "Failed to reset sandbox schema.");
        return;
      }
      if (json.data?.sandbox) {
        setSandbox(json.data.sandbox);
      }
      setColumns([]);
      setRows([]);
      setStatementResults([]);
      setTruncated(false);
      setExecutionTimeMs(null);
      setShowResetConfirm(false);
      setStatusMessage("Sandbox schema cleared. All tables removed.");
    } catch {
      setError("Network error resetting sandbox.");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls: single Liquid Glass toolbar, solid editor/results panels */}
      <GlassSurface
        backdropBlur
        className="flex flex-col md:flex-row md:items-center justify-between p-5 gap-4"
      >
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent-ink mb-1">
            <Terminal className="w-4 h-4" aria-hidden="true" />
            <span>ISOLATED MYSQL 8.4 SANDBOX</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-text">
            Freeform SQL Playground
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Runs in a dedicated per-sandbox MySQL account with strict schema isolation, DDL/DML timeouts, and quotas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            data-testid="playground-quota-tables"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-border text-xs font-mono text-text-muted"
          >
            <TableIcon className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
            <span>
              {tableCount} / {maxTables} tables
            </span>
          </div>

          <div
            data-testid="playground-quota-storage"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-border text-xs font-mono text-text-muted"
          >
            <HardDrive className="w-3.5 h-3.5 text-accent-ink" aria-hidden="true" />
            <span>
              {formatBytes(usedBytes)} / {formatBytes(maxBytes)}
            </span>
          </div>

          <button
            type="button"
            data-testid="playground-reset-btn"
            disabled={isResetting || isRunning}
            onClick={() => setShowResetConfirm(true)}
            className="px-4 py-2 rounded-full border border-border hover:border-accent text-text hover:text-accent-ink text-sm font-medium inline-flex items-center gap-2 transition-colors focus-ring disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isResetting ? "Resetting..." : "Reset Schema"}</span>
          </button>
        </div>
      </GlassSurface>

      {/* Main Editor + Reusable Schema Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-[380px]">
          <SqlEditor
            value={sql}
            onChange={handleSqlChange}
            onRun={handleRun}
            onReset={handleResetEditorSql}
            isRunning={isRunning}
            showSubmit={false}
            runLabel="Run Query"
          />
        </div>

        <aside aria-label="Sandbox Tables" className="h-[380px]">
          <SchemaExplorer
            title="Sandbox Schema Explorer"
            badge={sandbox ? sandbox.ownerType.toUpperCase() : "LAZY"}
            tables={schemaTables}
            emptyMessage="No tables created yet. Run a CREATE TABLE statement to inspect schema metadata here."
            testId="playground-schema-panel"
            onPreviewTable={handlePreviewTable}
          />
        </aside>
      </div>

      {/* Results & Output Section */}
      <section
        aria-label="Execution Output"
        data-testid="playground-results-panel"
        className="rounded-card bg-surface border border-border p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-text-muted">
            <span>OUTPUT & STATEMENT LOG</span>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-text-muted">
            {executionTimeMs !== null && (
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {executionTimeMs}ms
              </span>
            )}
            <span>{columns.length > 0 ? `${rows.length} rows` : "0 rows"}</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-surface-raised border border-accent/40 text-accent-ink text-xs font-mono flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && !error && (
          <div
            role="status"
            className="p-3 rounded-xl bg-surface-raised border border-border text-text text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </div>
        )}

        {statementResults.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {statementResults.map((st) => (
              <span
                key={st.index}
                className="text-xs font-mono px-2.5 py-1 rounded bg-bg border border-border text-text-muted"
              >
                #{st.index} ({st.kind}): {st.message}
              </span>
            ))}
          </div>
        )}

        {truncated && (
          <div className="p-3 rounded-lg bg-surface-raised border border-border text-xs text-text-muted">
            Result set exceeded 1000 rows and was truncated to keep your browser responsive.
          </div>
        )}

        {columns.length > 0 ? (
          <div
            tabIndex={0}
            role="region"
            aria-label="Query results table"
            className="overflow-x-auto border border-border rounded-xl bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-border bg-surface-raised text-text">
                  {columns.map((col, idx) => (
                    <th key={idx} className="px-3 py-2 font-semibold whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r, rIdx) => (
                  <tr key={rIdx} className="hover:bg-surface transition-colors">
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 text-text whitespace-nowrap">
                        {cell === null ? (
                          <span className="text-text-muted italic">NULL</span>
                        ) : (
                          String(cell)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : !error && statementResults.length === 0 ? (
          <p className="text-sm text-text-muted text-center py-6 font-mono">
            Ready to execute. Write SQL above and click Run Query.
          </p>
        ) : null}
      </section>

      {/* Accessible Reset Schema Confirmation Dialog */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isResetting) {
              setShowResetConfirm(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="playground-reset-dialog-title"
            data-testid="playground-reset-dialog"
            className="bg-bg text-text border border-border rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div
                id="playground-reset-dialog-title"
                className="flex items-center gap-2 font-bold text-base text-text"
              >
                <AlertTriangle className="w-5 h-5 text-accent-ink" aria-hidden="true" />
                <span>Reset Sandbox Schema?</span>
              </div>
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                aria-label="Close reset confirmation"
                className="p-1 rounded-lg text-text-muted hover:text-text hover:bg-surface-raised transition-colors focus-ring"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-text-muted leading-relaxed">
              This will permanently drop all {tableCount} table(s) and their data inside your
              sandbox schema. Your SQL text in the editor will remain intact.
            </p>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                data-testid="playground-cancel-reset-btn"
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-lg bg-surface border border-border text-text hover:bg-surface-raised text-sm font-medium transition-colors focus-ring disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="playground-confirm-reset-btn"
                disabled={isResetting}
                onClick={handleConfirmResetSandbox}
                className="px-4 py-2 rounded-lg bg-accent text-on-accent font-semibold text-sm hover:opacity-90 transition-opacity focus-ring disabled:opacity-50"
              >
                {isResetting ? "Resetting..." : "Confirm Reset"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
