import Link from "next/link";
import { notFound } from "next/navigation";
import { TopicLayout, noteLink, OnThisPage } from "@/components/notes/topic-layout";
import { entries, modules } from "@/server/notes/topics";
import { BRAND_NAME } from "@/config/brand";

type Props = { params: Promise<{ module: string }> };
export const dynamicParams = false;
export function generateStaticParams() {
  return modules.map(item => ({ module: item.slug }));
}

async function lookup(params: Props["params"]) {
  const slug = (await params).module;
  return modules.find(item => item.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props) {
  const chapter = await lookup(params);
  return { title: chapter.title + " - " + BRAND_NAME, description: chapter.summary };
}

export default async function ModulePage({ params }: Props) {
  const chapter = await lookup(params);
  return (
    <TopicLayout moduleSlug={chapter.slug}>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{chapter.title}</h1>
      <p className="my-5 text-text-muted">{chapter.summary}</p>
      <OnThisPage ids={chapter.subtopics.map(group => group.slug)} sections={chapter.subtopics.map(group => group.title)} />
      {chapter.subtopics.map(group => (
        <section key={group.slug} id={group.slug} className="mt-8 scroll-mt-24">
          <h2 className="mb-3 text-xl font-semibold">{group.title}</h2>
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {entries.filter(item => item.module === chapter.slug && item.subtopic === group.slug).map(item => (
              <li key={item.slug}>
                <Link href={item.href} className={"block p-4 " + noteLink}>{item.title} →</Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </TopicLayout>
  );
}
