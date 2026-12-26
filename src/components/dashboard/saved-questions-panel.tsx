"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Trash2, ArrowRight } from "lucide-react";
import type { SavedQuestionItem } from "@/server/dashboard/stats";

interface SavedQuestionsPanelProps {
  initialSaved: SavedQuestionItem[];
}

export function SavedQuestionsPanel({ initialSaved }: SavedQuestionsPanelProps) {
  const router = useRouter();
  const [items, setItems] = useState<SavedQuestionItem[]>(initialSaved);
  const [removingSlug, setRemovingSlug] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRemove = async (slug: string) => {
    if (removingSlug) return;
    setRemovingSlug(slug);
    setError(null);
    try {
      const res = await fetch(`/api/questions/${encodeURIComponent(slug)}/save`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        setError("Failed to remove saved question.");
        return;
      }
      setItems((prev) => prev.filter((item) => item.slug !== slug));
      router.refresh();
    } catch {
      setError("Network error while removing saved question.");
    } finally {
      setRemovingSlug(null);
    }
  };

  return (
    <section
      aria-labelledby="saved-questions-heading"
      data-testid="saved-questions-panel"
      className="rounded-card bg-surface border border-border p-6"
    >
      <div className="flex items-center justify-between pb-4 border-b border-border mb-4">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-accent-ink" aria-hidden="true" />
          <h2 id="saved-questions-heading" className="text-lg font-bold text-text">
            Saved Questions
          </h2>
        </div>
        <span className="text-xs font-mono text-text-muted">{items.length} saved</span>
      </div>

      {error && (
        <div role="alert" className="mb-4 p-3 rounded-lg bg-surface-raised border border-accent/40 text-accent-ink text-xs">
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-sm text-text-muted py-4">
          No saved questions yet. Bookmark problems while practicing to review them here.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.slug}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-bg border border-border"
            >
              <div className="min-w-0">
                <Link
                  href={`/practice/${item.slug}`}
                  className="font-semibold text-sm text-text hover:text-accent-ink transition-colors focus-ring rounded inline-flex items-center gap-1.5"
                >
                  <span className="truncate">
                    <span className="font-mono text-text-muted mr-1.5">#{item.problemNumber}</span>{" "}
                    {item.title}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </Link>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-text-muted mt-1">
                  <span>{item.topicTitle}</span>
                  <span>•</span>
                  <span>{item.difficulty.toUpperCase()}</span>
                  {item.status && (
                    <>
                      <span>•</span>
                      <span className="text-accent-ink uppercase">{item.status}</span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={removingSlug === item.slug}
                onClick={() => handleRemove(item.slug)}
                aria-label={`Remove ${item.title} from saved questions`}
                className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface text-xs text-text-muted hover:text-text hover:border-accent transition-colors focus-ring disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
