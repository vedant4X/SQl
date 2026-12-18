import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpDown,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle,
  Database,
  Filter,
  GitMerge,
  Layers,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  Workflow,
  Zap,
} from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { GlassSurface } from "@/components/ui/glass-surface";
import { getCurriculumLevels, getAllTopics } from "@/server/curriculum/catalog";

export const metadata: Metadata = {
  title: `Curriculum - ${BRAND_NAME}`,
  description: "Browse 10 fully open MySQL 8.4 curriculum tiers and interactive practice topics.",
};

const TOPIC_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "select-basics": Database,
  "where-filtering": SlidersHorizontal,
  distinct: Filter,
  "ordering-pagination": ArrowUpDown,
  "aggregation-grouping": BarChart3,
  joins: GitMerge,
  "subqueries-exists": Layers,
  ctes: Workflow,
  "ranking-windows": Trophy,
  "offset-aggregate-windows": TrendingUp,
  "case-strings-dates": Calendar,
  "query-optimization": Zap,
};

export default function CurriculumPage() {
  const levels = getCurriculumLevels();
  const topics = getAllTopics();
  const levelOneTopics = topics.filter((t) => t.level === 1);
  const firstTopicByLevel = new Map<number, string>();
  for (const t of topics) {
    if (!firstTopicByLevel.has(t.level)) {
      firstTopicByLevel.set(t.level, t.slug);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12 md:py-16">
        <div className="max-w-3xl mb-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent-ink mb-3">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>OPEN CURRICULUM</span>
          </div>
          <h1 className="text-3xl sm:text-ios-title md:text-ios-display font-bold tracking-tight text-text mb-4">
            SQL Learning Path
          </h1>
          <p className="text-base sm:text-lg text-text-muted leading-relaxed">
            10 progressive levels covering relational projections, complex multi-table joins, subqueries,
            window analytics, and database performance. No level is locked; choose any topic at any time.
          </p>
        </div>

        {/* Level 1 Active Topics Highlight */}
        <section className="mb-14">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <span className="text-xs font-mono font-semibold text-accent-ink uppercase tracking-wider block mb-1">
                Level 01 Available Topics
              </span>
              <h2 className="text-2xl font-bold text-text">SQL Fundamentals Practice Modules</h2>
            </div>
            <span className="text-xs font-mono text-text-muted bg-surface px-3 py-1.5 rounded-full border border-border whitespace-nowrap shrink-0">
              96 Interactive Problems
            </span>
          </div>

          <div className="dd-assemble grid grid-cols-1 md:grid-cols-3 gap-6">
            {levelOneTopics.map((t) => {
              const IconComponent = TOPIC_ICONS[t.slug] || Layers;
              return (
                <GlassSurface
                  key={t.slug}
                  interactive
                  className="p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="w-10 h-10 rounded-lg bg-surface-raised flex items-center justify-center text-accent-ink mb-4 border border-border">
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-mono text-text-muted uppercase">
                        Module 0{t.order}
                      </span>
                      <span className="text-xs font-mono text-accent-ink font-medium">
                        {t.questionCount} Questions
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-text mb-1">{t.title}</h3>
                    <p className="text-xs font-mono text-text-muted uppercase tracking-wider mb-3">
                      {t.subtitle}
                    </p>
                    <p className="text-sm text-text-muted leading-relaxed">
                      {t.description}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                    <span className="text-xs font-mono text-text-muted flex items-center gap-1">
                      <CheckCircle className="w-3.5 h-3.5 text-accent-ink" /> Unlocked
                    </span>
                    <Link
                      href={`/curriculum/${t.slug}`}
                      className="text-sm font-medium text-accent-ink inline-flex items-center gap-1.5 hover:underline focus-ring rounded"
                    >
                      View Problems <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </GlassSurface>
              );
            })}
          </div>
        </section>

        {/* 10 Curriculum Levels Overview */}
        <section>
          <div className="mb-6">
            <span className="text-xs font-mono font-semibold text-accent-ink uppercase tracking-wider block mb-1">
              Curriculum Roadmap
            </span>
            <h2 className="text-2xl font-bold text-text">All 10 Mastery Tiers</h2>
          </div>

          <div className="dd-assemble grid grid-cols-1 md:grid-cols-2 gap-6">
            {levels.map((lvl) => (
              <GlassSurface
                key={lvl.level}
                interactive
                className="p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-mono font-semibold text-accent-ink uppercase tracking-wider">
                      Level {lvl.level < 10 ? `0${lvl.level}` : lvl.level}
                    </span>
                    <span className="text-xs font-mono text-text-muted flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      {lvl.topicCount} Topics
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-text mb-1">{lvl.title}</h3>
                  <p className="text-xs font-medium text-text-muted uppercase tracking-wider mb-3">
                    {lvl.subtitle}
                  </p>
                  <p className="text-sm text-text-muted leading-relaxed">
                    {lvl.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                  <span className="text-xs font-mono text-text-muted">
                    {lvl.questionCount > 0 ? `${lvl.questionCount} Questions Available` : "Open Curriculum"}
                  </span>
                  {firstTopicByLevel.get(lvl.level) ? (
                    <Link
                      href={`/curriculum/${firstTopicByLevel.get(lvl.level)}`}
                      className="text-sm font-medium text-accent-ink inline-flex items-center gap-1.5 hover:underline focus-ring rounded"
                    >
                      Start Level {lvl.level < 10 ? `0${lvl.level}` : lvl.level}{" "}
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <span className="text-xs font-mono text-text-muted uppercase tracking-wider">
                      Fully Unlocked
                    </span>
                  )}
                </div>
              </GlassSurface>
            ))}
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
