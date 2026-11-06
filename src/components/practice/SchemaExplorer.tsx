"use client";

import React, { useState } from "react";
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
  dataset: string;
  tables: TableMeta[];
  questionSlug: string;
}

export function SchemaExplorer({
  dataset,
  tables,
  questionSlug,
}: SchemaExplorerProps) {
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {};
      tables.forEach((t) => {
        initial[t.name] = true;
      });
      return initial;
    }
  );

  const [previewTable, setPreviewTable] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewData, setPreviewData] = useState<{
    columns: string[];
    rows: unknown[][];
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const toggleTable = (name: string) => {
    setExpandedTables((prev) => ({
      ...prev,
      [name]: !prev[name],
    }));
  };

  const handleOpenPreview = async (tableName: string) => {
    setPreviewTable(tableName);
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewData(null);

    try {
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
    <div className="flex flex-col h-full bg-surface border border-border rounded-xl overflow-hidden shadow-sm">
      {/* Explorer Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 bg-surface-muted border-b border-border text-sm font-semibold">
        <Database className="w-4 h-4 text-primary-500" />
        <span className="truncate">Schema: {dataset}</span>
      </div>

      {/* Explorer Tree */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tables.map((table) => {
          const isExpanded = !!expandedTables[table.name];
          return (
            <div
              key={table.name}
              className="border border-border/60 rounded-lg overflow-hidden bg-surface-muted/20"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-surface-muted/50 hover:bg-surface-muted transition-colors">
                <button
                  type="button"
                  onClick={() => toggleTable(table.name)}
                  className="flex items-center gap-1.5 text-xs font-mono font-medium text-foreground text-left flex-1"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5 text-foreground/50" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5 text-foreground/50" />
                  )}
                  <TableIcon className="w-3.5 h-3.5 text-primary-500" />
                  <span>{table.name}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenPreview(table.name)}
                  title={`Preview first 10 rows of ${table.name}`}
                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-foreground/70 hover:text-foreground bg-surface border border-border rounded hover:border-primary-500/50 transition-colors"
                >
                  <Eye className="w-3 h-3 text-primary-500" />
                  <span>Preview</span>
                </button>
              </div>

              {isExpanded && (
                <div className="p-2 space-y-1 bg-surface divide-y divide-border/30">
                  {table.columns.map((col) => (
                    <div
                      key={col.name}
                      className="flex items-center justify-between pt-1 pb-1 text-xs font-mono"
                    >
                      <span className="text-foreground/90 flex items-center gap-1">
                        {col.isPrimary && (
                          <span className="text-[10px] text-amber-500 font-bold">
                            PK
                          </span>
                        )}
                        <span>{col.name}</span>
                      </span>
                      <span className="text-[11px] text-foreground/50 lowercase">
                        {col.type}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Preview Modal */}
      {previewTable && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-surface border border-border rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-muted">
              <div className="flex items-center gap-2 font-mono text-sm font-semibold">
                <TableIcon className="w-4 h-4 text-primary-500" />
                <span>Preview: {previewTable} (First 10 sample rows)</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTable(null)}
                className="p-1 rounded-lg text-foreground/60 hover:text-foreground hover:bg-surface border border-transparent hover:border-border transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {previewLoading ? (
                <div className="flex items-center justify-center py-12 text-sm text-foreground/60 animate-pulse">
                  Loading preview data...
                </div>
              ) : previewError ? (
                <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
                  {previewError}
                </div>
              ) : previewData && previewData.rows.length > 0 ? (
                <div className="overflow-x-auto border border-border rounded-lg">
                  <table className="w-full text-left text-xs font-mono border-collapse">
                    <thead className="bg-surface-muted text-foreground/80 border-b border-border">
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
                        <tr key={rIdx} className="hover:bg-surface-muted/40">
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="px-3 py-1.5 whitespace-nowrap">
                              {cell === null ? (
                                <span className="text-foreground/30 italic">NULL</span>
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
                <div className="text-center py-8 text-xs text-foreground/50">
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
