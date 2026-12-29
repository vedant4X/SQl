import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Award, Zap, Target, Flame, ArrowRight, Activity, Compass } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { getSessionCookieName, SESSION_COOKIE_NAME, validateSession } from "@/server/auth/session";
import { getUserDashboardData } from "@/server/dashboard/stats";
import { SolutionsPanel } from "@/components/dashboard/solutions-panel";
import { SavedQuestionsPanel } from "@/components/dashboard/saved-questions-panel";

export const metadata: Metadata = {
  title: `Dashboard - ${BRAND_NAME}`,
  description: "View your SQL mastery stats, solved solutions, current streak, and recommended questions.",
};

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await validateSession(token) : null;

  if (!session) {
    redirect("/login");
  }

  const data = await getUserDashboardData(session.userId, session.user.timezone);
  const firstRecommendedHref = data.recommendedQuestions[0]
    ? `/practice/${data.recommendedQuestions[0].slug}`
    : "/curriculum";

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-border gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-accent-ink mb-2">
              {session.user.displayName} • {data.solvedCount} / {data.totalQuestions} Solved
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-text">Learner Dashboard</h1>
            <p className="text-sm text-text-muted mt-1">
              Deterministic progress tracking across all curriculum modules.
            </p>
          </div>
          <div className="flex items-center gap-3 self-start sm:self-auto">
            <Link
              href="/settings"
              className="px-5 py-2.5 rounded-full border border-border hover:border-accent text-text hover:text-accent-ink text-sm font-medium transition-colors focus-ring"
            >
              Settings
            </Link>
            <Link
              href={firstRecommendedHref}
              className="btn-sweep px-6 py-2.5 rounded-full bg-accent text-on-accent text-sm font-semibold inline-flex items-center gap-2 focus-ring shadow-sm"
            >
              Practice Next <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <section aria-label="Mastery Statistics" className="dd-assemble grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div data-testid="stat-total-xp" className="dd-prism-edge rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Total XP</span>
              <Zap className="w-4 h-4 text-gold-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{data.totalXp}</div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-surface-2 overflow-hidden">
              <div
                className="dd-conduit h-full rounded-full bg-green"
                style={{
                  width: `${Math.min(
                    100,
                    Math.max(
                      8,
                      data.nextLevelXp > data.currentLevelFloorXp
                        ? Math.round(
                            ((data.totalXp - data.currentLevelFloorXp) /
                              (data.nextLevelXp - data.currentLevelFloorXp)) *
                              100
                          )
                        : 100
                    )
                  )}%`,
                }}
              />
            </div>
            <p className="text-xs text-text-muted mt-1.5">
              {Math.max(0, data.nextLevelXp - data.totalXp)} XP to Level {data.level + 1}
            </p>
          </div>

          <div data-testid="stat-level" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Level</span>
              <Award className="w-4 h-4 text-gold-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{data.level}</div>
            <p className="text-xs text-text-muted mt-1">
              From {data.currentLevelFloorXp} XP
            </p>
          </div>

          <div data-testid="stat-streak" className="dd-prism-edge rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Day Streak</span>
              <span className="dd-streak-ring inline-flex items-center justify-center w-6 h-6 rounded-full bg-surface-2">
                <Flame className="w-3.5 h-3.5 text-gold-ink" aria-hidden="true" />
              </span>
            </div>
            <div className="text-3xl font-bold font-mono text-text">{data.streak}</div>
            <p className="text-xs text-text-muted mt-1 truncate" title={data.timezone}>
              {data.timezone}
            </p>
          </div>

          <div data-testid="stat-accuracy" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Accuracy</span>
              <Target className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">
              {data.accuracy !== null ? `${data.accuracy}%` : "—"}
            </div>
            <p className="text-xs text-text-muted mt-1">
              {data.correctAttempts} / {data.attempts} accepted
            </p>
          </div>

          <div data-testid="stat-attempts" className="rounded-card bg-surface border border-border p-5 col-span-2 lg:col-span-1">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Attempts</span>
              <Activity className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{data.attempts}</div>
            <p className="text-xs text-text-muted mt-1">
              {data.solvedCount} / {data.totalQuestions} curriculum questions solved
            </p>
          </div>
        </section>

        <section aria-label="Interview progress" className="rounded-card bg-surface border border-border p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Interview Progress</h2>
            <p data-testid="stat-interview-solved" className="text-sm text-text-muted">
              {data.interviewSolvedCount} / {data.interviewTotalQuestions} questions solved
            </p>
          </div>
          <Link href="/interview" className="text-sm font-medium text-accent-ink hover:underline focus-ring rounded">
            Practice Interview Questions
          </Link>
        </section>

        {/* Recommended Next Questions */}
        <section
          aria-labelledby="recommended-heading"
          data-testid="recommended-questions"
          className="rounded-card bg-surface border border-border p-6"
        >
          <div className="flex items-center justify-between pb-4 border-b border-border mb-5">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-accent-ink" aria-hidden="true" />
              <h2 id="recommended-heading" className="text-lg font-bold text-text">
                Recommended Next Questions
              </h2>
            </div>
            <Link
              href="/curriculum"
              className="text-xs font-mono text-accent-ink hover:underline focus-ring rounded"
            >
              All Topics
            </Link>
          </div>

          {data.recommendedQuestions.length === 0 ? (
            <p className="text-sm text-text-muted py-4">
              You have solved every available curriculum question. Great mastery!
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.recommendedQuestions.map((q, idx) => (
                <Link
                  key={q.slug}
                  href={`/practice/${q.slug}`}
                  className={`${idx === 0 ? "dd-trace " : ""}group rounded-xl bg-bg border border-border hover:border-accent p-4 flex items-center justify-between gap-3 transition-[border-color] focus-ring`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[11px] font-mono uppercase text-accent-ink font-semibold">
                        {q.status === "attempted" ? "Continue Attempt" : "Next Up"}
                      </span>
                      <span className="text-[11px] font-mono text-text-muted">•</span>
                      <span className="text-[11px] font-mono text-text-muted uppercase">
                        {q.topicTitle}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-text group-hover:text-accent-ink truncate">
                      <span className="font-mono text-text-muted mr-1.5">#{q.problemNumber}</span>{" "}
                      {q.title}
                    </h3>
                    <span className="text-xs font-mono text-text-muted mt-1 block">
                      {q.difficulty.toUpperCase()} • {q.dataset}
                    </span>
                  </div>
                  <ArrowRight
                    className="w-4 h-4 text-text-muted group-hover:text-accent-ink shrink-0"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Saved Questions */}
        <SavedQuestionsPanel initialSaved={data.savedQuestions} />

        {/* Your Solutions backed by GET /api/solutions */}
        <SolutionsPanel timezone={data.timezone} />
      </main>

      <Footer />
    </div>
  );
}
