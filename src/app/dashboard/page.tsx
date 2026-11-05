import type { Metadata } from "next";
import Link from "next/link";
import { Award, Zap, Target, Flame, ArrowRight } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: `Dashboard - ${BRAND_NAME}`,
  description: "View your SQL mastery stats, solved solutions, current streak, and recommended questions.",
};

export default function DashboardPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-8 border-b border-border gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-text">Learner Dashboard</h1>
            <p className="text-sm text-text-muted mt-1">
              Deterministic progress tracking across all 10 curriculum levels.
            </p>
          </div>
          <Link
            href="/curriculum"
            className="btn-sweep px-6 py-2.5 rounded-full bg-accent text-on-accent text-sm font-semibold inline-flex items-center gap-2 focus-ring shadow-sm self-start sm:self-auto"
          >
            Practice Next <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
          <div className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Total XP</span>
              <Zap className="w-4 h-4 text-accent" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">0</div>
          </div>

          <div className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Level</span>
              <Award className="w-4 h-4 text-accent" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">1</div>
          </div>

          <div className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Day Streak</span>
              <Flame className="w-4 h-4 text-accent" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">0</div>
          </div>

          <div className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Accuracy</span>
              <Target className="w-4 h-4 text-accent" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">—</div>
          </div>
        </div>

        {/* Saved Solutions Table Empty State (11A) */}
        <div className="rounded-card bg-surface border border-border p-8 text-center">
          <h2 className="text-lg font-bold text-text mb-2">Your Solutions</h2>
          <p className="text-sm text-text-muted mb-6">
            Solve a question to see your solutions here.
          </p>
          <Link
            href="/curriculum"
            className="inline-flex px-6 py-2.5 rounded-full border border-border hover:border-accent text-sm font-medium transition-colors focus-ring"
          >
            Go to Curriculum
          </Link>
        </div>
      </main>

      <Footer />
    </div>
  );
}
