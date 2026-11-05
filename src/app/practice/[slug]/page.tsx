import type { Metadata } from "next";
import Link from "next/link";
import { Play, Send, RotateCcw, ChevronLeft, Database } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";

interface PracticePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PracticePageProps): Promise<Metadata> {
  const { slug } = await params;
  const title = slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  return {
    title: `${title} - Practice IDE - ${BRAND_NAME}`,
    description: `Solve ${title} in MySQL 8.4 against deterministic hidden test suites.`,
  };
}

export default async function PracticePage({ params }: PracticePageProps) {
  const { slug } = await params;
  const formattedTitle = slug.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 flex flex-col p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
        {/* Practice Header Bar */}
        <div className="flex flex-wrap items-center justify-between pb-4 border-b border-border gap-4 mb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/curriculum"
              aria-label="Back to curriculum"
              className="p-1.5 rounded-lg border border-border hover:border-accent text-text focus-ring"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </Link>
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-text-muted">
                <span className="text-accent uppercase">Level 01</span>
                <span>•</span>
                <span>employeedb</span>
              </div>
              <h1 className="text-lg sm:text-xl font-bold text-text">{formattedTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="p-2 rounded-full border border-border text-text hover:border-accent focus-ring"
              title="Reset to starter query"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="px-4 py-2 rounded-full border border-border hover:border-accent text-text text-sm font-medium inline-flex items-center gap-2 focus-ring"
              title="Run against sample data (Ctrl+Enter)"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Run</span>
            </button>
            <button
              type="button"
              className="btn-sweep px-5 py-2 rounded-full bg-accent text-on-accent text-sm font-semibold inline-flex items-center gap-2 focus-ring shadow-sm"
              title="Submit for grading (Ctrl+Shift+Enter)"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Submit</span>
            </button>
          </div>
        </div>

        {/* 3-Column IDE Layout (11) */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[500px]">
          {/* Left: Problem Panel (~30% / 4 cols) */}
          <div className="lg:col-span-4 rounded-card bg-surface border border-border p-5 flex flex-col justify-between overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-border mb-4 text-xs font-mono text-text-muted">
                <span>PROBLEM BRIEF</span>
                <span className="px-2 py-0.5 rounded bg-surface-raised text-accent border border-border">
                  Easy • 20 XP
                </span>
              </div>
              <h2 className="text-base font-bold text-text mb-2">Description</h2>
              <p className="text-sm text-text-muted leading-relaxed mb-4">
                Write a SQL query to retrieve all employee names and their respective salaries that are
                strictly greater than the overall company average salary.
              </p>
              <h3 className="text-xs font-mono text-text-muted uppercase mb-2">Output Specifications</h3>
              <ul className="text-xs font-mono text-text-muted list-disc pl-4 space-y-1">
                <li>Columns: <code className="text-accent">first_name</code>, <code className="text-accent">last_name</code>, <code className="text-accent">salary</code></li>
                <li>Ordering: Unordered multiset</li>
              </ul>
            </div>

            <div className="pt-4 border-t border-border flex items-center justify-between text-xs text-text-muted">
              <span>3 Hints Available</span>
              <button type="button" className="text-accent hover:underline focus-ring rounded">
                Unlock Hint 1 (−20% XP)
              </button>
            </div>
          </div>

          {/* Center: Editor on top, Results below (~45% / 5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Editor Container */}
            <div className="flex-1 rounded-card bg-surface border border-border p-4 flex flex-col min-h-[260px]">
              <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-mono text-text-muted">
                <span>SQL IDE (MySQL 8.4)</span>
                <span>Ctrl+Enter to Run</span>
              </div>
              <textarea
                aria-label="SQL Query Editor"
                defaultValue={`-- Write your query here\nSELECT first_name, last_name, salary\nFROM employees\nJOIN salaries USING (employee_id)\nWHERE salary > 80000;`}
                className="flex-1 w-full bg-transparent font-mono text-sm text-text p-2 resize-none outline-none focus:ring-0 leading-relaxed"
                spellCheck={false}
              />
            </div>

            {/* Results Container */}
            <div className="h-44 rounded-card bg-surface border border-border p-4 flex flex-col">
              <div className="flex items-center justify-between pb-2 border-b border-border text-xs font-mono text-text-muted">
                <span>TEST RESULTS</span>
                <span>Ready</span>
              </div>
              <div className="flex-1 flex items-center justify-center font-mono text-xs text-text-muted">
                Press Run (Ctrl+Enter) to preview results against the sample dataset.
              </div>
            </div>
          </div>

          {/* Right: Schema Explorer (~25% / 3 cols) */}
          <div className="lg:col-span-3 rounded-card bg-surface border border-border p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-border mb-3 text-xs font-mono text-text-muted">
              <span className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5" aria-hidden="true" />
                SCHEMA EXPLORER
              </span>
              <span>4 tables</span>
            </div>

            <div className="space-y-3 font-mono text-xs text-text-muted overflow-y-auto">
              <div className="p-2.5 rounded bg-surface-raised border border-border">
                <div className="font-bold text-text mb-1">employees</div>
                <div className="text-[11px] space-y-0.5">
                  <div className="flex justify-between"><span>employee_id (PK)</span><span>INT</span></div>
                  <div className="flex justify-between"><span>first_name</span><span>VARCHAR</span></div>
                  <div className="flex justify-between"><span>last_name</span><span>VARCHAR</span></div>
                  <div className="flex justify-between"><span>department_id (FK)</span><span>INT</span></div>
                </div>
              </div>

              <div className="p-2.5 rounded bg-surface-raised border border-border">
                <div className="font-bold text-text mb-1">salaries</div>
                <div className="text-[11px] space-y-0.5">
                  <div className="flex justify-between"><span>employee_id (PK, FK)</span><span>INT</span></div>
                  <div className="flex justify-between"><span>salary</span><span>DECIMAL</span></div>
                  <div className="flex justify-between"><span>from_date (PK)</span><span>DATE</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
