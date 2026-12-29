import Link from "next/link";
import { TopicLayout } from "@/components/notes/topic-layout";
import { modules } from "@/server/notes/topics";
import { BRAND_NAME } from "@/config/brand";

export const metadata = { title: "SQL Topic Notes - " + BRAND_NAME };

export default function TopicsPage() {
  return (
    <TopicLayout>
      <h1 className="mb-6 text-3xl font-bold tracking-tight sm:text-4xl">SQL Topic Notes</h1>
      <ol className="grid gap-4 sm:grid-cols-2">
        {modules.map(module => (
          <li key={module.slug}>
            <Link href={"/notes/topics/" + module.slug} className="block h-full rounded-card border border-border bg-surface p-5 hover:border-accent focus-ring">
              <h2 className="text-xl font-semibold">{module.title}</h2>
              <p className="mt-2 text-text-muted">{module.summary}</p>
              <ul className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm text-accent-ink">
                {module.subtopics.map(group => <li key={group.slug}>{group.title}</li>)}
              </ul>
            </Link>
          </li>
        ))}
      </ol>
    </TopicLayout>
  );
}
