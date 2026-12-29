import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { InterviewCatalog } from "@/components/interview/interview-catalog";
import { BRAND_NAME } from "@/config/brand";
import { getSessionCookieName, SESSION_COOKIE_NAME, validateSession } from "@/server/auth/session";
import { getInterviewQuestions } from "@/server/curriculum/catalog";
import { getAppPool } from "@/server/db/pools";

export const metadata: Metadata = {
  title: "SQL Interview Practice - " + BRAND_NAME,
  description: "Practice 12 SQL interview patterns across three levels with automatic MySQL grading.",
};

export default async function InterviewPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get(getSessionCookieName())?.value ?? cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const questions = getInterviewQuestions();
  const progress = new Map<string, "attempted" | "solved">();
  let signedIn = false;
  let progressError = false;

  try {
    const session = token ? await validateSession(token) : null;
    signedIn = Boolean(session);
    if (session) {
      const [rows] = await getAppPool().query<RowDataPacket[]>(
        "SELECT question_id, status FROM question_progress WHERE user_id = ?",
        [session.userId]
      );
      for (const row of rows) {
        progress.set(row.question_id, row.status);
      }
    }
  } catch (error) {
    progressError = true;
    console.error("Interview progress lookup failed:", error);
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />
      <main id="main-content" className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-10 md:py-14">
        <header className="mb-7 border-b border-border pb-6">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">SQL Interview Practice</h1>
          <p className="mt-3 text-text-muted">Work through common interview patterns and test your queries against real MySQL data.</p>
        </header>
        {progressError && <p role="status" className="mb-4 text-sm text-text-muted">Your progress is temporarily unavailable. You can still open questions.</p>}
        <InterviewCatalog
          questions={questions.map((question) => ({ ...question, status: progress.get(question.slug) ?? null }))}
          showProgress={signedIn && !progressError}
        />
      </main>
      <Footer />
    </div>
  );
}
