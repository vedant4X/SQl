"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ChevronRight, ListTree, X } from "lucide-react";
import type { modules, TopicEntry } from "@/server/notes/topics";

type Branch = (typeof modules)[number];
type TreeEntry = Pick<TopicEntry, "slug" | "title" | "href" | "keywords">;
interface Chapter {
  slug: string;
  title: string;
  subtopics: {
    slug: string;
    title: string;
    concepts: TreeEntry[];
  }[];
}

export function TopicBrowser({ tree, current, currentModule }: {
  tree: Chapter[];
  current?: string;
  currentModule?: Branch["slug"];
}) {
  const [search, setSearch] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = words.length ? tree.flatMap(module =>
    module.subtopics.flatMap(group => group.concepts.flatMap(item => {
      const path = module.title + " / " + group.title;
      const haystack = [path, item.title, ...(item.keywords ?? []), item.slug.replaceAll("-", " ")].join(" ").toLowerCase();
      return words.every(word => haystack.includes(word)) ? [{ ...item, path }] : [];
    }))
  ) : [];

  const browse = (
    <div className="space-y-4">
      <label className="grid gap-2 text-sm font-semibold">
        Search SQL topics
        <input type="search" className="min-w-0 w-full rounded-lg border border-border bg-bg px-3 py-2.5 text-base font-normal focus-ring"
          placeholder="Title or keyword" value={search} onChange={event => setSearch(event.target.value)} />
      </label>
      {words.length ? (
        <>
          <p role="status" className="text-sm text-text-muted">{matches.length ? matches.length + " matches" : "No matching topics."}</p>
          <ul className="divide-y divide-border">
            {matches.map(hit => (
              <li key={hit.href}>
                <Link href={hit.href} className="block py-3 rounded hover:text-accent-ink focus-ring">
                  <span className="block text-xs text-text-muted">{hit.path}</span>{hit.title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <ul className="divide-y divide-border">
          {tree.map(module => (
            <li key={module.slug}>
              <details className="group" open={currentModule === module.slug}>
                <summary className="flex cursor-pointer items-center gap-2 py-3 rounded font-semibold list-none focus-ring">
                  <ChevronRight size={16} aria-hidden="true" className="shrink-0 group-open:rotate-90" />{module.title}
                </summary>
                <Link href={"/notes/topics/" + module.slug} className="block pl-6 py-2 text-accent-ink hover:underline focus-ring">Module overview</Link>
                <ul className="ml-2 border-l border-border pl-3">
                  {module.subtopics.map(group => (
                    <li key={group.slug}>
                      <details open={group.concepts.some(item => item.slug === current)}>
                        <summary className="cursor-pointer rounded py-2 font-medium focus-ring">{group.title}</summary>
                        <ul className="ml-3">
                          {group.concepts.map(item => (
                            <li key={item.slug}>
                              <Link href={item.href} aria-current={current === item.slug ? "page" : undefined}
                                className="block rounded-md px-2 py-2 text-text-muted hover:text-accent-ink aria-[current=page]:bg-surface-raised aria-[current=page]:text-accent-ink focus-ring">
                                {item.title}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:sticky lg:top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto rounded-card border border-border bg-surface p-4 text-sm">
        <nav aria-label="Topic tree">{browse}</nav>
      </aside>
      <button type="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}
        className="lg:hidden inline-flex items-center gap-2 border border-border rounded-lg px-3 py-2 bg-surface text-sm focus-ring">
        <ListTree size={18} aria-hidden="true" /> Browse topics
      </button>
      <dialog ref={dialog} aria-label="SQL topic navigator"
        onClick={event => {
          if ((event.target as Element).closest("a")) dialog.current?.close();
        }}
        className="m-0 h-dvh max-h-dvh w-[min(90vw,24rem)] max-w-full overflow-y-auto bg-surface px-4 pb-6 text-text backdrop:bg-bg/80">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-surface py-3">
          <strong>SQL Topic Notes</strong>
          <button type="button" className="p-2 rounded-md focus-ring" aria-label="Close topics" onClick={() => dialog.current?.close()}>
            <X aria-hidden="true" size={20} />
          </button>
        </div>
        <nav aria-label="Mobile topic tree" className="text-sm">{browse}</nav>
      </dialog>
    </>
  );
}
