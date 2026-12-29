import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { NotesShell } from "@/components/notes/notes-shell";
import { NoteTable } from "@/components/notes/note-table";
import { noteLink, TopicLayout, OnThisPage, sectionId } from "@/components/notes/topic-layout";
import { modules, coreNotes } from "@/server/notes/topics";
import { NoteCode } from "@/components/notes/note-code";
import { BRAND_NAME } from "@/config/brand";
import { INTERVIEW_LEVELS } from "@/config/interview";
import { getAllTopics, getInterviewQuestions } from "@/server/curriculum/catalog";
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
    <section id={sectionId(title)} className="scroll-mt-24 min-w-0 space-y-3">
      <h2 className="text-xl font-bold text-text">{title}</h2>
      {children}
    </section>
  );
}

export default async function NotePage({ params }: NotePageProps) {
  const { slug } = await params;
  const notes = getNotes().filter(item => item.slug.startsWith("iv-") === slug.startsWith("iv-"));
  const index = notes.findIndex((item) => item.slug === slug);
  const note = notes[index];
  if (!note) notFound();

  const previous = notes[index - 1];
  const next = notes[index + 1];
  const questions = getInterviewQuestions().filter((question) => note.questions.includes(question.slug));

  const entry = coreNotes.find(item => item.slug === slug);
  const body = (
        <article className="mt-4 space-y-8 break-words leading-relaxed text-text-muted">
          <h1 className="border-b border-border pb-5 text-3xl sm:text-4xl font-bold tracking-tight text-text">{note.title}</h1>
          {entry && <OnThisPage sections={["In one line","Picture it","Use it when","Template","Worked example","Why it works","Traps","Say this in the interview","30-second recall","Now solve"]} />}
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
  );
  if (entry) {
    const chapter = modules.find(item => item.slug === entry.module)!;
    const practice = getAllTopics().filter(topic => chapter.curriculum.includes(topic.slug));
    return (
      <TopicLayout moduleSlug={entry.module} entry={entry}>
        {body}
        <ul className="mt-6 space-y-2">
          {practice.map(topic => (
            <li key={topic.slug}><Link href={"/curriculum/" + topic.slug} className={noteLink}>Practice · {topic.title}</Link></li>
          ))}
        </ul>
      </TopicLayout>
    );
  }

  return (
    <NotesShell section="interview">
      <div className="mx-auto max-w-3xl">
        <Link href="/notes" className="text-accent-ink hover:underline focus-ring">All SQL notes</Link>
        {body}
        <nav aria-label="Adjacent notes" className="mt-10 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          {previous && <Link rel="prev" href={"/notes/" + previous.slug} className="rounded text-accent-ink hover:underline focus-ring">← Previous · {previous.title}</Link>}
          {next && <Link rel="next" href={"/notes/" + next.slug} className="rounded text-accent-ink hover:underline focus-ring sm:col-start-2 sm:text-right">Next · {next.title} →</Link>}
        </nav>
      </div>
    </NotesShell>
  );
}
