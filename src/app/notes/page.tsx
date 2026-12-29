import type { Metadata } from "next";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { NotesIndex } from "@/components/notes/notes-index";
import { BRAND_NAME } from "@/config/brand";
import { getNotes } from "@/server/notes/catalog";

export const metadata: Metadata = {
  title: "SQL Notes - " + BRAND_NAME,
  description: "Short SQL notes with mental models, working queries, and interview practice.",
};

export default function NotesPage() {
  const notes = getNotes().map(({ slug, title, pattern, oneLine }) => ({ slug, title, pattern, oneLine }));

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-14">
        <header className="mb-7 border-b border-border pb-6">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">SQL Notes</h1>
          <p className="mt-3 text-text-muted">Review a pattern, try a worked query, and put it to use in an interview question.</p>
        </header>
        <NotesIndex notes={notes} />
      </main>
      <Footer />
    </div>
  );
}
