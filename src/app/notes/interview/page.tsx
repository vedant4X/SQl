import { NotesShell } from "@/components/notes/notes-shell";
import { NotesIndex } from "@/components/notes/notes-index";
import { BRAND_NAME } from "@/config/brand";
import { getNotes } from "@/server/notes/catalog";

export const metadata = { title: "Interview Question Notes - " + BRAND_NAME };

export default function InterviewNotesPage() {
  const notes = getNotes()
    .filter(note => note.slug.startsWith("iv-"))
    .map(({ slug, title, pattern, oneLine }) => ({ slug, title, pattern, oneLine }));

  return (
    <NotesShell section="interview">
      <header className="mb-7">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Interview Question Notes</h1>
        <p className="mt-3 text-text-muted">Review a pattern, try a worked query, and put it to use in an interview question.</p>
      </header>
      <NotesIndex notes={notes} />
    </NotesShell>
  );
}
