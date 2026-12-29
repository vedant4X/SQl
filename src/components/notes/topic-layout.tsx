import Link from "next/link";
import type { ReactNode } from "react";
import { modules, entries, adjacent, type TopicEntry } from "@/server/notes/topics";
import { NotesShell } from "./notes-shell";
import { TopicBrowser } from "./topic-browser";

export const noteLink = "rounded font-medium text-accent-ink hover:underline focus-ring";

const navigation = modules.map(chapter => ({
  slug: chapter.slug,
  title: chapter.title,
  subtopics: chapter.subtopics.map(group => ({
    slug: group.slug,
    title: group.title,
    concepts: entries.filter(entry => entry.module === chapter.slug && entry.subtopic === group.slug)
      .map(({ title, slug, href, keywords }) => ({ title, slug, href, keywords })),
  })),
}));

export function TopicLayout({ moduleSlug, entry, children }: {
  moduleSlug?: string;
  entry?: TopicEntry;
  children: ReactNode;
}) {
  const chapter = navigation.find(item => item.slug === moduleSlug);
  const group = chapter?.subtopics.find(item => item.slug === entry?.subtopic);
  const moduleHref = "/notes/topics/" + moduleSlug;
  const { previous, next } = entry ? adjacent(entry.slug) : {};

  return (
    <NotesShell section="topics">
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10">
        <TopicBrowser tree={navigation} currentModule={moduleSlug} current={entry?.slug} />
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <nav aria-label="Breadcrumbs" className="mb-4 text-sm text-text-muted">
            <ol className="flex flex-wrap gap-2">
              <li><Link className={noteLink} href="/notes">Notes</Link></li>
              <li> / {chapter ? <Link className={noteLink} href="/notes/topics">SQL topics</Link> : "SQL topics"}</li>
              {chapter && <li> / {entry ? <Link className={noteLink} href={moduleHref}>{chapter.title}</Link> : chapter.title}</li>}
              {group && <li> / <Link className={noteLink} href={moduleHref + "#" + group.slug}>{group.title}</Link></li>}
              {entry && <li aria-current="page"> / {entry.title}</li>}
            </ol>
          </nav>
          {children}
          {entry && (
            <nav aria-label="Concept navigation" className="mt-10 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
              {previous && <Link rel="prev" href={previous.href} className={noteLink}>← Previous · {previous.title}</Link>}
              {next && <Link rel="next" href={next.href} className={noteLink + " sm:col-start-2 sm:text-right"}>Next · {next.title} →</Link>}
            </nav>
          )}
        </div>
      </div>
    </NotesShell>
  );
}

export function OnThisPage({ sections, ids }: { sections: string[]; ids?: string[] }) {
  return (
    <nav aria-label="On this page" className="rounded-card border border-border p-4 bg-surface">
      <p className="mb-2 text-sm font-semibold text-text">On this page</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {sections.map((title, index) => <li key={title}><Link href={"#" + (ids?.[index] ?? sectionId(title))} className={noteLink}>{title}</Link></li>)}
      </ul>
    </nav>
  );
}

export function sectionId(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, "");
}
