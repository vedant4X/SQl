import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { NoteCode } from "@/components/notes/note-code";
import { BRAND_NAME } from "@/config/brand";
import { INTERVIEW_LEVELS } from "@/config/interview";
import { getInterviewQuestions } from "@/server/curriculum/catalog";
import { getNotes } from "@/server/notes/catalog";

type NotePageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getNotes().map(({ slug }) => ({ slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: NotePageProps): Promise<Metadata> {
  const { slug } = await params;
  const note = getNotes().find((item) => item.slug === slug);
  return note ? { title: note.title + " - " + BRAND_NAME, description: note.oneLine } : {};
}

function NoteSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-xl font-bold text-text">{title}</h2>
      {children}
    </section>
  );
}

function NoteTable({ label, columns, rows }: {
  label: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="min-w-0 overflow-x-auto rounded-xl border border-border bg-surface focus-ring">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="p-3 text-left font-semibold text-text">{label}</caption>
        <thead className="bg-surface-raised text-text">
          <tr>{columns.map((column) => <th key={column} scope="col" className="px-3 py-2 whitespace-nowrap">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, columnIndex) => <td key={columnIndex} className="px-3 py-2 whitespace-nowrap">{cell ?? "NULL"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function NotePage({ params }: NotePageProps) {
  const { slug } = await params;
  const notes = getNotes();
  const index = notes.findIndex((item) => item.slug === slug);
  const note = notes[index];
  if (!note) notFound();

  const previous = notes[index - 1];
  const next = notes[index + 1];
  const questions = getInterviewQuestions().filter((question) => note.questions.includes(question.slug));

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-10 md:py-14">
        <Link href="/notes" className="rounded text-sm font-semibold text-accent-ink hover:underline focus-ring">All SQL notes</Link>
        <article className="mt-4 space-y-8 break-words leading-relaxed text-text-muted">
          <h1 className="border-b border-border pb-5 text-3xl sm:text-4xl font-bold tracking-tight text-text">{note.title}</h1>
          <NoteSection title="In one line"><p>{note.oneLine}</p></NoteSection>
          <NoteSection title="Picture it">
            <p>{note.picture.text}</p>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              <NoteTable label="Before" {...note.picture.before} />
              <NoteTable label="After" {...note.picture.after} />
            </div>
          </NoteSection>
          <NoteSection title="Use it when">
            <ul className="list-disc space-y-1 pl-5">{note.signals.map((signal) => <li key={signal}>{signal}</li>)}</ul>
          </NoteSection>
          <NoteSection title="Template"><NoteCode code={note.template} label="SQL template" /></NoteSection>
          <NoteSection title="Worked example">
            <p>Dataset <code className="font-mono text-text">{note.example.dataset}</code></p>
            <NoteCode code={note.example.query} label="example SQL" />
            <NoteTable label="Sample output (up to five rows)" {...note.example.output} />
          </NoteSection>
          <NoteSection title="Why it works">
            <ol className="list-decimal space-y-1 pl-5">{note.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          </NoteSection>
          <NoteSection title="Traps">
            <dl className="space-y-3">{note.traps.map(({ wrong, fix }) => (
              <div key={wrong} className="rounded-xl border border-border bg-surface p-3">
                <dt className="font-semibold text-text">{wrong}</dt>
                <dd className="mt-1">{fix}</dd>
              </div>
            ))}</dl>
          </NoteSection>
          <NoteSection title="Say this in the interview"><p>{note.interview}</p></NoteSection>
          <NoteSection title="30-second recall">
            <ul className="list-disc space-y-1 pl-5">{note.recall.map((item) => <li key={item}>{item}</li>)}</ul>
          </NoteSection>
          <NoteSection title="Now solve">
            <ul className="space-y-2">
              {questions.map((question) => (
                <li key={question.slug}>
                  <Link href={"/practice/" + question.slug} className="flex flex-wrap justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-text hover:border-accent focus-ring">
                    <span><span className="mr-2 font-mono text-text-muted">Q{question.order}</span>{" "}{question.title}</span>
                    <span className="text-sm text-text-muted">{INTERVIEW_LEVELS.find(({ level }) => level === question.level)?.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </NoteSection>
        </article>
        <nav aria-label="Adjacent notes" className="mt-10 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          {previous && <Link rel="prev" href={"/notes/" + previous.slug} className="rounded text-accent-ink hover:underline focus-ring">← Previous · {previous.title}</Link>}
          {next && <Link rel="next" href={"/notes/" + next.slug} className="rounded text-accent-ink hover:underline focus-ring sm:col-start-2 sm:text-right">Next · {next.title} →</Link>}
        </nav>
      </main>
      <Footer />
    </div>
  );
}
