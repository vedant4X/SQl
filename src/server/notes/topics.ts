import { getEntries, readTree } from "./topic-schema.mjs";

export const modules = readTree();
export const entries = getEntries(modules);
export type TopicEntry = (typeof entries)[number];
export const coreNotes = entries.filter(entry => entry.existing);

export function adjacent(slug: string) {
  const index = entries.findIndex(item => item.slug === slug);
  return { previous: entries[index - 1], next: entries[index + 1] };
}
