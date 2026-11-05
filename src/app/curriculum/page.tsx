import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen, Layers } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { getCurriculumLevels } from "@/server/curriculum/catalog";

export const metadata: Metadata = {
  title: `Curriculum - ${BRAND_NAME}`,
  description: "Browse 10 fully open MySQL 8.4 curriculum tiers and interactive practice topics.",
};

export default function CurriculumPage() {
  const levels = getCurriculumLevels();

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-12 md:py-16">
        <div className="max-w-3xl mb-12">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-accent mb-3">
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>OPEN CURRICULUM</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-text mb-4">
            SQL Learning Path
          </h1>
          <p className="text-base sm:text-lg text-text-muted leading-relaxed">
            10 progressive levels covering relational projections, complex multi-table joins, subqueries,
            window analytics, and database performance. No level is locked; choose any topic at any time.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {levels.map((lvl) => (
            <div
              key={lvl.level}
              className="rounded-card bg-surface border border-border p-6 flex flex-col justify-between hover:border-accent/40 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-mono font-semibold text-accent uppercase tracking-wider">
                    Level 0{lvl.level}
                  </span>
                  <span className="text-xs font-mono text-text-muted flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                    {lvl.topicCount} Topics
                  </span>
                </div>
                <h2 className="text-xl font-bold text-text mb-1">{lvl.title}</h2>
                <p className="text-xs font-medium text-text-muted uppercase tracking-wider mb-3">
                  {lvl.subtitle}
                </p>
                <p className="text-sm text-text-muted leading-relaxed">
                  {lvl.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
                <span className="text-xs font-mono text-text-muted">
                  Fully Unlocked
                </span>
                <Link
                  href={`/practice/employee-salaries-above-average`}
                  className="text-sm font-medium text-accent inline-flex items-center gap-1.5 hover:underline focus-ring rounded"
                >
                  Start Level 0{lvl.level} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>

      <Footer />
    </div>
  );
}
