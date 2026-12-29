import Link from "next/link";
import type { ReactNode } from "react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export function NotesShell({ section, children }: {
  section?: "interview" | "topics";
  children: ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-8">
        {section && (
          <nav aria-label="Note sections" className="flex flex-wrap gap-x-5 gap-y-3 border-b border-border mb-6 text-sm font-semibold">
            {(["interview", "topics"] as const).map((key) => (
              <Link key={key} href={"/notes/" + key} aria-current={section === key ? "page" : undefined}
                className="py-3 border-b-2 border-transparent text-text-muted aria-[current=page]:border-accent aria-[current=page]:text-accent-ink hover:text-text focus-ring">
                {key === "topics" ? "SQL Topic Notes" : "Interview Question Notes"}
              </Link>
            ))}
          </nav>
        )}
        {children}
      </main>
      <Footer />
    </div>
  );
}
