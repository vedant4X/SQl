import Link from "next/link";
import { Terminal, Database, CheckCircle2, Cpu, ArrowRight } from "lucide-react";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { SkipToContent } from "@/components/skip-to-content";
import { HeroBlobs } from "@/components/hero-blobs";
import { HeroSlider } from "@/components/hero-slider";
import { LenisScroller } from "@/components/lenis-scroller";
import { ScrollReveal } from "@/components/scroll-reveal";
import { SpotlightCard } from "@/components/spotlight-card";
import { getDatasetsCatalog } from "@/server/datasets/catalog";
import { getCurriculumLevels } from "@/server/curriculum/catalog";

export default function LandingPage() {
  const datasets = getDatasetsCatalog();
  const curriculumLevels = getCurriculumLevels();

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text selection:bg-accent selection:text-on-accent">
      <SkipToContent />
      <LenisScroller />

      {/* Hero Section: Full-bleed Deep Graphite (min 100vh, min 640px) */}
      <section className="relative w-full min-h-screen min-h-[640px] bg-graphite text-cloud overflow-hidden flex flex-col">
        <HeroBlobs />
        <Navbar />

        <div className="relative z-10 flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 flex flex-col justify-center">
          <HeroSlider />
        </div>
      </section>

      <main id="main-content" className="flex-1">
        {/* Section 1: How Grading Works (Light Cloud section for visual rhythm) */}
        <section className="w-full py-20 md:py-28 bg-cloud text-graphite border-y border-graphite/10">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-2xl mx-auto mb-16">
              <span className="reveal-init inline-block text-xs font-semibold tracking-widest uppercase text-graphite/70 mb-3 font-mono">
                AUTHENTIC EXECUTION
              </span>
              <h2 className="reveal-init text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-graphite mb-4">
                How Quro Grading Works
              </h2>
              <p className="reveal-init text-base sm:text-lg text-graphite/70 leading-relaxed">
                Most platforms use client-side regex or fragile mock engines. Quro runs every query
                against isolated, transactional MySQL 8.4 instances with strict hidden data validation.
              </p>
            </ScrollReveal>

            <ScrollReveal className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {/* Step 1 */}
              <div className="reveal-init bg-graphite/[0.03] border border-graphite/[0.08] rounded-card p-8 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-lg mb-6 shadow-sm">
                    01
                  </div>
                  <h3 className="text-xl font-bold text-graphite mb-3 flex items-center gap-2">
                    <Terminal className="w-5 h-5 text-graphite/80" aria-hidden="true" />
                    Write Real SQL
                  </h3>
                  <p className="text-sm sm:text-base text-graphite/70 leading-relaxed">
                    Craft standard MySQL 8.4 statements in our bundled Monaco IDE with intelligent syntax
                    highlighting and automatic query formatting.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-graphite/[0.08] text-xs font-mono text-graphite/60">
                  Single-statement SELECT / WITH
                </div>
              </div>

              {/* Step 2 */}
              <div className="reveal-init bg-graphite/[0.03] border border-graphite/[0.08] rounded-card p-8 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-lg mb-6 shadow-sm">
                    02
                  </div>
                  <h3 className="text-xl font-bold text-graphite mb-3 flex items-center gap-2">
                    <Database className="w-5 h-5 text-graphite/80" aria-hidden="true" />
                    Run Against Sample Data
                  </h3>
                  <p className="text-sm sm:text-base text-graphite/70 leading-relaxed">
                    Test your logic interactively against student-visible sample schemas. Inspect exact
                    output shapes, columns, and row counts before submission.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-graphite/[0.08] text-xs font-mono text-graphite/60">
                  Instant execution & preview
                </div>
              </div>

              {/* Step 3 */}
              <div className="reveal-init bg-graphite/[0.03] border border-graphite/[0.08] rounded-card p-8 flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-full bg-accent text-on-accent flex items-center justify-center font-bold text-lg mb-6 shadow-sm">
                    03
                  </div>
                  <h3 className="text-xl font-bold text-graphite mb-3 flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-graphite/80" aria-hidden="true" />
                    Graded on Hidden Tests
                  </h3>
                  <p className="text-sm sm:text-base text-graphite/70 leading-relaxed">
                    Passing requires identical results across two hidden test variants loaded with NULL
                    edge cases, ties, boundary dates, and empty joins.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-graphite/[0.08] text-xs font-mono text-graphite/60">
                  Zero trivial or hardcoded bypasses
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Section 2: Real Datasets (Dark Section with Spotlight Cards) */}
        <section id="datasets" className="w-full py-20 md:py-28 bg-bg text-text">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-2xl mx-auto mb-16">
              <span className="reveal-init inline-block text-xs font-semibold tracking-widest uppercase text-text-muted mb-3 font-mono">
                PRODUCTION SCHEMAS
              </span>
              <h2 className="reveal-init text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-text mb-4">
                15 Real Relational Datasets
              </h2>
              <p className="reveal-init text-base sm:text-lg text-text-muted leading-relaxed">
                Practice against authentic multi-table schemas modeled from real-world systems. Every dataset
                features relational foreign keys, indexes, and deterministic seed data.
              </p>
            </ScrollReveal>

            <ScrollReveal className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {datasets.map((ds) => (
                <SpotlightCard key={ds.name} className="reveal-init flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-xs uppercase font-mono px-2.5 py-1 rounded bg-surface-raised border border-border text-accent">
                        {ds.category}
                      </span>
                      <span className="text-xs font-mono text-text-muted">
                        {ds.tableCount} {ds.tableCount === 1 ? "table" : "tables"}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-text mb-2">{ds.displayName}</h3>
                    <p className="text-sm text-text-muted leading-relaxed mb-4">
                      {ds.description}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-border flex items-center justify-between text-xs font-mono text-text-muted">
                    <span>Schema: {ds.name}</span>
                    <span className="text-accent flex items-center gap-1">
                      Ready <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  </div>
                </SpotlightCard>
              ))}
            </ScrollReveal>
          </div>
        </section>

        {/* Section 3: Open Curriculum (10 Levels) */}
        <section className="w-full py-20 md:py-28 bg-surface border-t border-border">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6">
            <ScrollReveal className="text-center max-w-2xl mx-auto mb-16">
              <span className="reveal-init inline-block text-xs font-semibold tracking-widest uppercase text-accent mb-3 font-mono">
                PROGRESSION
              </span>
              <h2 className="reveal-init text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-text mb-4">
                Fully Open Curriculum
              </h2>
              <p className="reveal-init text-base sm:text-lg text-text-muted leading-relaxed">
                No paywalls, no artificial locks. 10 progressive tiers from fundamental projections to
                complex window analytics, fully accessible from day one.
              </p>
            </ScrollReveal>

            <ScrollReveal className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {curriculumLevels.map((lvl) => (
                <div
                  key={lvl.level}
                  className="reveal-init rounded-card bg-bg border border-border p-6 flex flex-col justify-between hover:border-accent/50 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-mono text-accent font-semibold tracking-wider uppercase">
                        Level 0{lvl.level}
                      </span>
                      <span className="text-xs font-mono text-text-muted">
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
                      Open Access
                    </span>
                    <Link
                      href="/curriculum"
                      className="text-sm font-medium text-accent inline-flex items-center gap-1.5 hover:underline focus-ring rounded"
                    >
                      Explore topics <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ))}
            </ScrollReveal>

            {/* Bottom CTA Card */}
            <ScrollReveal className="mt-16 text-center">
              <div className="reveal-init inline-flex flex-col sm:flex-row items-center gap-6 p-8 rounded-card bg-surface-raised border border-border max-w-3xl mx-auto">
                <div className="text-center sm:text-left">
                  <h3 className="text-xl font-bold text-text mb-1">
                    Ready to write real SQL queries?
                  </h3>
                  <p className="text-sm text-text-muted">
                    No sign-up required to test sample questions in the sandbox.
                  </p>
                </div>
                <Link
                  href="/curriculum"
                  className="btn-sweep px-8 py-3 rounded-full bg-accent text-on-accent font-semibold text-sm whitespace-nowrap focus-ring shadow-md"
                >
                  Start Practicing Now
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
