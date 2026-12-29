import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, MessagesSquare } from "lucide-react";
import { NotesShell } from "@/components/notes/notes-shell";
import { BRAND_NAME } from "@/config/brand";
import { getNotes } from "@/server/notes/catalog";
import { entries } from "@/server/notes/topics";

export const metadata: Metadata = {
  title: "SQL Notes - " + BRAND_NAME,
  description: "Study SQL by topic or review a pattern before an interview.",
};

export default function NotesPage() {
  const options = [
    {
      name: "Interview Question Notes",
      href: "/notes/interview",
      count: getNotes().filter(note => note.slug.startsWith("iv-")).length,
      description: "Recognize common question patterns and practice explaining your approach.",
      Icon: MessagesSquare,
    },
    {
      name: "SQL Topic Notes",
      href: "/notes/topics",
      count: entries.length,
      description: "Explore SQL from your first table to query plans and database design.",
      Icon: BookOpen,
    },
  ];

  return (
    <NotesShell>
      <h1 className="pt-4 text-3xl sm:text-4xl font-bold tracking-tight">SQL Notes</h1>
      <ul className="mt-8 grid gap-5 md:grid-cols-2">
        {options.map(({ name, href, count, description, Icon }) => (
          <li key={href}>
            <Link href={href} className="group flex h-full flex-col rounded-card border border-border bg-surface p-6 sm:p-8 hover:border-accent focus-ring">
              <div className="flex items-center justify-between text-accent-ink">
                <Icon aria-hidden="true" size={28} />
                <span className="font-mono text-sm">{count} notes</span>
              </div>
              <h2 className="mt-7 flex items-center justify-between gap-3 text-2xl font-bold tracking-tight group-hover:text-accent-ink">
                {name}<ArrowRight className="shrink-0" aria-hidden="true" />
              </h2>
              <p className="mt-3 text-text-muted">{description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </NotesShell>
  );
}
