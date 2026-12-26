import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { ArrowLeft, ArrowRight, CheckCircle2, Circle, Database } from "lucide-react";
import type { RowDataPacket } from "mysql2";
import { BRAND_NAME } from "@/config/brand";
import { GalleryBack } from "@/components/GalleryBack";
import { DiscPrint } from "@/components/DiscPrint";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { GlassSurface } from "@/components/ui/glass-surface";
import { getTopic } from "@/server/curriculum/catalog";
import { validateSession, getSessionCookieName, SESSION_COOKIE_NAME } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";

interface PageProps {
  params: Promise<{ topic: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { topic: topicSlug } = await params;
  const topicData = getTopic(topicSlug);
  if (!topicData) {
    return { title: `Topic Not Found - ${BRAND_NAME}` };
  }
  return {
    title: `${topicData.topic.title} - ${BRAND_NAME}`,
    description: topicData.topic.description,
  };
}

export default async function TopicPage({ params }: PageProps) {
  const { topic: topicSlug } = await params;
  const topicData = getTopic(topicSlug);

  if (!topicData) {
    notFound();
  }

  const { topic, questions } = topicData;

  // Retrieve user session and progress if authenticated
  const cookieStore = await cookies();
  const sessionToken =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const progressMap = new Map<string, { status: string; attempts: number }>();

  if (sessionToken) {
    try {
      const session = await validateSession(sessionToken);
      if (session) {
        const pool = getAppPool();
        const [rows] = await pool.query<RowDataPacket[]>(
          "SELECT question_id, status, attempts FROM question_progress WHERE user_id = ?",
          [session.userId]
        );
        for (const r of rows) {
          progressMap.set(r.question_id, {
            status: r.status,
            attempts: r.attempts,
          });
        }
      }
    } catch (err) {
      console.error("Failed to query progress on topic page:", err);
    }
  }

  const solvedCount = questions.filter(
    (q) => progressMap.get(q.slug)?.status === "solved"
  ).length;

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 md:py-14">
        {/* Breadcrumb Navigation */}
        <div className="mb-8 pressing-header">
          <GalleryBack slug={topic.slug} />
          <Link
            href="/curriculum"
            className="text-xs font-mono text-text-muted hover:text-accent-ink inline-flex items-center gap-1.5 focus-ring rounded mb-4"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Curriculum
          </Link>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-8">
            <div className="flex gap-5 items-center"><div className="topic-disc" aria-hidden="true" style={{backgroundImage: "url(/pressings/"+topic.order+".webp)"}}>
                <DiscPrint topic={topic} />
              </div><div className="max-w-2xl">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-mono font-semibold text-accent-ink uppercase tracking-wider">
                  CD {String(topic.order).padStart(2,"0")} / Level {topic.level}
                </span>
                <span className="text-xs font-mono text-text-muted">•</span>
                <span className="text-xs font-mono text-text-muted uppercase">
                  {topic.subtitle}
                </span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-text mb-3">
                {topic.title}
              </h1>
              <p className="text-base text-text-muted leading-relaxed">
                {topic.description}
              </p>
            </div></div>

            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-surface border border-border px-4 py-3 text-right">
                <span className="text-xs font-mono text-text-muted block">Progress</span>
                <span className="text-lg font-bold font-mono text-accent-ink">
                  {solvedCount} / {questions.length}
                </span>
                <span className="text-xs font-mono text-text-muted ml-1">Solved</span>
              </div>
            </div>
          </div>
        </div>

        {/* Question List */}
        <div className="space-y-3 problem-tracks">
          <div className="flex items-center justify-between text-xs font-mono text-text-muted px-4 py-2 uppercase tracking-wider">
            <span>Problem ({questions.length})</span>
            <div className="flex items-center gap-6">
              <span className="hidden sm:inline">Dataset</span>
              <span className="hidden sm:inline">Difficulty</span>
              <span>Status</span>
            </div>
          </div>

          {(() => {
            const orderedQuestions = [
              ...questions.filter((item) => progressMap.get(item.slug)?.status !== "solved"),
              ...questions.filter((item) => progressMap.get(item.slug)?.status === "solved"),
            ];
            const activeSlug = orderedQuestions.find(
              (item) => progressMap.get(item.slug)?.status !== "solved"
            )?.slug;
            return orderedQuestions.map((q,index) => {
              const progress = progressMap.get(q.slug);
              const isSolved = progress?.status === "solved";
              const isAttempted = progress?.status === "attempted";
              const isActiveTarget = q.slug === activeSlug;

              return (
                <Link
                  key={q.slug}
                  style={{animationDelay: Math.min(index, 9) * 45 + "ms"}}
                  href={`/practice/${q.slug}`}
                  className={`group block rounded-glass focus-ring ${isActiveTarget ? "dd-trace" : ""}`}
                >
                <GlassSurface
                  interactive
                  className="flex items-center justify-between p-4 sm:p-5"
                >
                <div className="flex items-center gap-4 min-w-0 pr-4">
                  <span className="text-xs font-mono text-text-muted w-12 shrink-0">
                    #{q.problemNumber}
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-text group-hover:text-accent-ink transition-colors break-words">
                      {q.title}
                    </h2>
                    <span className="text-xs font-mono text-text-muted sm:hidden block mt-0.5">
                      {q.difficulty.toUpperCase()} • {q.dataset}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-4 sm:gap-6 shrink-0">
                  <span className="hidden sm:inline-flex items-center gap-1 text-xs font-mono text-text-muted bg-surface-raised px-2.5 py-1 rounded border border-border">
                    <Database className="w-3 h-3" />
                    {q.dataset}
                  </span>

                  <span
                    className={`hidden sm:inline-block text-xs font-mono px-2.5 py-1 rounded border ${
                      q.difficulty === "easy"
                        ? "text-text border-border bg-surface-raised"
                        : q.difficulty === "medium"
                        ? "text-gold-ink border-gold/50 bg-surface-raised"
                        : "bg-gold text-on-gold border-gold font-bold"
                    }`}
                  >
                    {q.difficulty.toUpperCase()}
                  </span>

                  <div className="flex items-center gap-2 sm:w-24 justify-end">
                    {isSolved ? (
                      <span className="text-xs font-mono text-accent-ink inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4 text-accent-ink" />
                        <span className="hidden sm:inline">Solved</span>
                      </span>
                    ) : isAttempted ? (
                      <span className="text-xs font-mono text-text-muted inline-flex items-center gap-1">
                        <Circle className="w-4 h-4 text-accent-ink/70" />
                        <span className="hidden sm:inline">Tried</span>
                      </span>
                    ) : (
                      <span className="text-xs font-mono text-accent-ink inline-flex items-center gap-1 group-hover:underline">
                        <span>Solve</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>
                </GlassSurface>
              </Link>
              );
            });
          })()}
        </div>
      </main>

      <Footer />
    </div>
  );
}
