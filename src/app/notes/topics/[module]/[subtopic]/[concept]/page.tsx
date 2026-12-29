import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { NoteCode } from "@/components/notes/note-code";
import { NoteTable } from "@/components/notes/note-table";
import { TopicLayout, noteLink, OnThisPage, sectionId } from "@/components/notes/topic-layout";
import { modules, entries } from "@/server/notes/topics";
import { readConcept } from "@/server/notes/topic-schema.mjs";
import { getNotes } from "@/server/notes/catalog";
import { getAllTopics } from "@/server/curriculum/catalog";
import { BRAND_NAME } from "@/config/brand";

type Props = { params: Promise<{ module: string; subtopic: string; concept: string }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return entries.filter(entry => entry.file).map(({ module, subtopic, slug }) => ({ module, subtopic, concept: slug }));
}

async function lookup(params: Props["params"]) {
  const { module, subtopic, concept } = await params;
  const entry = entries.find(item => item.module === module && item.subtopic === subtopic && item.slug === concept && item.file);
  if (!entry) notFound();
  return { entry, note: readConcept(entry) };
}

export async function generateMetadata({ params }: Props) {
  const { entry, note } = await lookup(params);
  return { title: entry.title + " - " + BRAND_NAME, description: note.oneLine };
}

function Concepts({ label, slugs }: { label: string; slugs: string[] }) {
  return (
    <li>
      <strong>{label}</strong>
      {slugs.length === 0 && <span> · Start here</span>}
      {slugs.map(slug => {
        const target = entries.find(item => item.slug === slug)!;
        return <span key={slug}> · <Link href={target.href} className={noteLink}>{target.title}</Link></span>;
      })}
    </li>
  );
}

export default async function ConceptPage({ params }: Props) {
  const { entry, note } = await lookup(params);
  const chapter = modules.find(item => item.slug === entry.module)!;
  const pattern = getNotes().find(item => item.slug === note.pattern)!;
  const practice = getAllTopics().filter(topic => chapter.curriculum.includes(topic.slug));
  const [basic, harder] = note.examples;
  const sections: [string, ReactNode][] = [
    ["In one line", <p key="line" className="text-lg text-text">{note.oneLine}</p>],
    ["Explanation", note.explanation.map(line => <p key={line}>{line}</p>)],
    ["Picture it", <div key="picture" className="space-y-3">
      <p>{note.picture}</p>
      <NoteCode code={note.input} label="input SQL" />
      <div className="grid min-w-0 gap-3 xl:grid-cols-2">
        <NoteTable label="Input" {...note.before} />
        <NoteTable label="Output" {...basic.output} />
      </div>
    </div>],
    ["Syntax", <div key="syntax" className="space-y-3">
      <NoteCode code={note.syntax} label="SQL syntax" />
      {note.illustration && <>
        <p className="font-semibold text-text">Illustration · Not run</p>
        <NoteCode code={note.illustration.sql} label="illustration SQL" />
      </>}
    </div>],
    ["Worked examples", [basic, harder].map(({ dataset, query, why, output }, index) => (
      <div key={query} className="space-y-3 pb-3">
        <h3 className="font-semibold text-text">{index ? "Harder" : "Basic"} · {dataset}</h3>
        <NoteCode code={query} label={index ? "advanced SQL" : "basic SQL"} />
        <NoteTable label={index ? "Harder example output" : "Basic example output"} {...output} />
        <p>{why}</p>
      </div>
    ))],
    ["Edge cases", <ul key="edges" className="list-disc pl-5">{note.edges.map(edge => <li key={edge}>{edge}</li>)}</ul>],
    ["Common mistakes", <dl key="mistake" className="rounded-xl border border-border bg-surface p-4">
      <dt className="font-semibold text-text">{note.mistake.wrong}</dt>
      <dd className="mt-2">{note.mistake.fix}</dd>
    </dl>],
    ["MySQL 8.4 notes", <p key="mysql">{note.mysql}</p>],
    ["Interview angle", <div key="interview">
      <p className="font-semibold text-text">{note.interview.question}</p>
      <p>{note.interview.answer}</p>
    </div>],
    ["30-second recall", <ul key="recall" className="list-disc pl-5">{note.recall.map(line => <li key={line}>{line}</li>)}</ul>],
    ["Next", <ul key="links" className="space-y-2">
      <Concepts label="Prerequisites" slugs={note.prerequisites} />
      <Concepts label="Related" slugs={note.related} />
      {practice.map(topic => <li key={topic.slug}>Practice · <Link className={noteLink} href={"/curriculum/" + topic.slug}>{topic.title}</Link></li>)}
      <li>Interview · <Link className={noteLink} href={"/notes/" + pattern.slug}>{pattern.title}</Link></li>
    </ul>],
  ];

  return (
    <TopicLayout moduleSlug={entry.module} entry={entry}>
      <article className="space-y-7 leading-relaxed text-text-muted">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text">{entry.title}</h1>
        <OnThisPage sections={sections.map(([title]) => title)} />
        {sections.map(([title, body]) => (
          <section key={title} id={sectionId(title)} className="scroll-mt-24 space-y-3">
            <h2 className="text-xl font-bold text-text">{title}</h2>
            {body}
          </section>
        ))}
      </article>
    </TopicLayout>
  );
}
