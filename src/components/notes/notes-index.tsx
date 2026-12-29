"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface NoteSummary {
  slug: string;
  title: string;
  pattern: string;
  oneLine: string;
}

export function NotesIndex({ notes }: { notes: NoteSummary[] }) {
  const [search, setSearch] = useState("");
  const terms = search.trim().toLowerCase().split(/\s+/);
  const results = notes.filter(({ title, pattern }) =>
    terms.every((term) => (title + " " + pattern).toLowerCase().includes(term))
  );

  return (
    <>
      <label className="mb-5 grid max-w-sm gap-1 text-sm font-medium">
        Search notes
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="rounded-lg border border-border bg-surface px-3 py-2 text-text focus-ring"
          placeholder="Search by title or pattern"
        />
      </label>
      <p aria-live="polite" className="mb-4 text-sm text-text-muted">
        {results.length === 0 ? "No notes match this search." : results.length + (results.length === 1 ? " note" : " notes")}
      </p>
      <ul className="grid gap-3 sm:grid-cols-2">
        {results.map((note) => (
          <li key={note.slug}>
            <Link href={"/notes/" + note.slug} className="group flex h-full items-center gap-3 rounded-card border border-border bg-surface p-4 hover:border-accent focus-ring">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold group-hover:text-accent-ink">{note.title}</h2>
                <p className="mt-1 text-sm text-text-muted">{note.oneLine}</p>
              </div>
              <ArrowRight className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
