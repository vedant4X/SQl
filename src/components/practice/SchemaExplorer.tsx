"use client";

import React, { useEffect, useState } from "react";
import { Database, Table as TableIcon, Eye, ChevronRight, ChevronDown, X } from "lucide-react";

export interface ColumnMeta {
  name: string;
  type: string;
  nullable: boolean;
  isPrimary?: boolean;
}

export interface TableMeta {
  name: string;
  columns: ColumnMeta[];
}

interface SchemaExplorerProps {
  dataset?: string;
  tables: TableMeta[];
  questionSlug?: string;
  title?: string;
  badge?: string;
  emptyMessage?: string;
  testId?: string;
  onPreviewTable?: (
    tableName: string
  ) => Promise<{ columns: string[]; rows: unknown[][] }>;
}

export function SchemaExplorer({
  dataset,
  tables,
  questionSlug,
  title,
  badge,
  emptyMessage = "No tables available in this schema.",
  testId,
  onPreviewTable,
}: SchemaExplorerProps) {
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({});

  const [previewTable, setPreviewTable] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<{
    columns: string[];
    rows: unknown[][];
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!previewTable) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewTable(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewTable]);

  const toggleTable = (name: string) => {
    setExpandedTables((prev) => ({
      ...prev,
      [name]: !(prev[name] ?? true),
    }));
  };

  const handleOpenPreview = async (tableName: string) => {
    setPreviewTable(tableName);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);

    try {
      if (onPreviewTable) {
        const preview = await onPreviewTable(tableName);
        setPreviewData(preview);
        return;
      }

      if (!questionSlug) {
        throw new Error("Table preview is unavailable");
      }

      const res = await fetch(`/api/questions/${questionSlug}/preview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table: tableName }),
      });

      if (!res.ok) {
        throw new Error("Failed to load table preview");
      }

      const json = await res.json();
      const data = json.data || json;
      const columns = (data.columns || []) as string[];
      const rawRows = (data.rows || []) as (unknown[] | Record<string, unknown>)[];
      const rows = rawRows.map((r) =>
        Array.isArray(r) ? r : columns.map((col) => (r as Record<string, unknown>)[col])
      );

      setPreviewData({ columns, rows });
    } catch (err: unknown) {
      setPreviewError((err as Error).message || "Preview failed");
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <div
      data-testid={testId}
      className="flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm"
    >
      {/* Explorer Header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-surface-raised border-b border-border text-sm font-semibold">
        <div className="flex items-center gap-2 min-w-0">
          <Database className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
          <span className="truncate">{title || `Schema: ${dataset ?? ""}`}</span>
        </div>
        {badge && (
          <span className="text-[11px] font-mono text-text-muted shrink-0">{badge}</span>
        )}
      </div>

      {/* Explorer Tree */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Schema tables"
        className="flex-1 overflow-y-auto p-3 space-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        {tables.length === 0 ? (
          <p className="text-xs text-text-muted py-6 text-center">{emptyMessage}</p>
        ) : (
          tables.map((table) => {
            const isExpanded = expandedTables[table.name] ?? true;
          return (
            <div
              key={table.name}
              className="border border-border rounded-lg overflow-hidden bg-surface"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-surface-raised hover:bg-surface-raised transition-colors">
                <button
                  type="button"
                  onClick={() => toggleTable(table.name)}
                  className="flex items-center gap-1.5 text-xs font-mono font-medium text-text text-left flex-1"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-text-muted" />
                  )}
                  <TableIcon className="w-3.5 h-3.5 text-accent-ink" />
                  <span>{table.name}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenPreview(table.name)}
                  title={`Preview first 10 rows of ${table.name}`}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-text-muted hover:text-text bg-surface border border-border rounded hover:border-accent/50 transition-colors"
                >
                  <Eye className="w-3 h-3 text-accent-ink" />
                  <span>Preview</span>
                </button>
              </div>

              {isExpanded && (
                <div className="p-2 space-y-1 bg-surface divide-y divide-border">
                  {table.columns.map((col) => (
                    <div
                      key={col.name}
                      className="flex items-center justify-between pt-1 pb-1 text-xs font-mono"
                    >
                      <span className="text-text flex items-center gap-1">
                        {col.isPrimary && (
                          <span className="text-[10px] text-accent-ink font-bold">
                            PK
                          </span>
                        )}
                        <span>{col.name}</span>
                      </span>
                      <span className="text-[11px] text-text-muted lowercase">
                        {col.type}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
        )}
      </div>

      {/* Preview Modal */}
      {previewTable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--backdrop-scrim)] backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewTable(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="schema-preview-title"
            className="dd-unfurl dd-prism-edge bg-bg text-text border border-border rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-raised">
              <div id="schema-preview-title" className="flex items-center gap-2 font-mono text-sm font-semibold">
                <TableIcon className="w-4 h-4 text-accent-ink" />
                <span>Preview: {previewTable} (First 10 sample rows)</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTable(null)}
                aria-label="Close table preview"
                className="p-1 rounded-lg text-text-muted hover:text-text hover:bg-surface border border-transparent hover:border-border transition-colors focus-ring"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {previewLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-text/60 animate-pulse">
                  Loading preview data...
                </div>
              ) : previewError ? (
                <div className="p-4 rounded-lg bg-surface-raised border border-accent/40 text-text text-xs">
                  {previewError}
                </div>
              ) : previewData && previewData.rows.length > 0 ? (
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Table preview rows"
                  className="overflow-x-auto border border-border rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="bg-surface-raised text-text-muted border-b border-border">
                      <tr>
                        {previewData.columns.map((c, i) => (
                          <th key={i} className="px-3 py-2 font-semibold">
                            {c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {previewData.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-surface-raised">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-1.5 whitespace-nowrap">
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
              ) : (
                <div className="text-center py-8 text-xs text-text-muted">
                  No preview rows available.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
