"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { INTERVIEW_LEVELS } from "@/config/interview";
import patterns from "@/config/interview-patterns.json";
import type { QuestionSummary } from "@/server/curriculum/catalog";

export function InterviewCatalog({ questions, showProgress }: {
  questions: QuestionSummary[];
  showProgress: boolean;
}) {
  const [activeLevel, setActiveLevel] = useState<number>(1);
  const [pattern, setPattern] = useState("");
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const levelQuestions = questions.filter((question) => question.level === activeLevel);
  const matching = levelQuestions.filter((question) => !pattern || question.topic === pattern);
  const solved = levelQuestions.filter((question) => question.status === "solved").length;

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = INTERVIEW_LEVELS.length - 1;
    const destinations: Record<string, number> = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    const next = destinations[event.key];
    setActiveLevel(INTERVIEW_LEVELS[next].level);
    tabs.current[next]?.focus();
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
        <div role="tablist" aria-label="Interview level" className="flex flex-wrap gap-2">
          {INTERVIEW_LEVELS.map(({ level, label }, index) => (
            <button
              key={level}
              ref={(node) => { tabs.current[index] = node; }}
              type="button"
              role="tab"
              id={"interview-tab-" + level}
              aria-controls={"interview-panel-" + level}
              aria-selected={activeLevel === level}
              tabIndex={activeLevel === level ? 0 : -1}
              onClick={() => setActiveLevel(level)}
              onKeyDown={(event) => moveTab(event, index)}
              className={activeLevel === level
                ? "rounded-full border border-accent bg-accent px-4 py-2 text-sm font-semibold text-on-accent focus-ring"
                : "rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-text hover:border-accent focus-ring"}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-sm font-medium">
          Pattern
          <select
            value={pattern}
            onChange={(event) => setPattern(event.target.value)}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-text focus-ring"
          >
            <option value="">All patterns</option>
            {Object.entries(patterns).map(([slug, title]) => <option key={slug} value={slug}>{title}</option>)}
          </select>
        </label>
      </div>
      {INTERVIEW_LEVELS.map(({ level }) => (
        <section
          key={level}
          id={"interview-panel-" + level}
          role="tabpanel"
          aria-labelledby={"interview-tab-" + level}
          hidden={activeLevel !== level}
        >
          {activeLevel === level && (
            <>
              {showProgress && (
                <div className="mb-5 max-w-sm">
                  <p className="mb-1 text-sm text-text-muted" aria-live="polite">{solved} of {levelQuestions.length} solved</p>
                  <progress aria-label="Questions solved in this level" value={solved} max={Math.max(levelQuestions.length, 1)} className="block h-2 w-full appearance-none overflow-hidden rounded-full bg-surface-raised [&::-webkit-progress-bar]:bg-surface-raised [&::-webkit-progress-value]:bg-accent [&::-moz-progress-bar]:bg-accent" />
                </div>
              )}
              {matching.length === 0 ? (
                <p role="status" className="rounded-card border border-border bg-surface p-5 text-text-muted">
                  No questions match this level and pattern.
                </p>
              ) : (
                <ul className="space-y-2">
                  {matching.map((question) => (
                    <li key={question.slug}>
                      <Link href={"/practice/" + question.slug} className="group flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 hover:border-accent focus-ring sm:gap-5">
                        <span className="shrink-0 font-mono text-sm text-text-muted">Q{question.problemNumber}</span>
                        <div className="min-w-0 flex-1">
                          <h2 className="font-semibold group-hover:text-accent-ink">{question.title}</h2>
                          <p className="text-sm text-text-muted">{patterns[question.topic as keyof typeof patterns]} · {question.dataset}</p>
                        </div>
                        {question.status === "solved" ? (
                          <span className="inline-flex items-center gap-1 text-sm text-accent-ink"><CheckCircle2 className="size-4" aria-hidden="true" />Solved</span>
                        ) : question.status === "attempted" ? (
                          <span className="text-sm text-text-muted">Attempted</span>
                        ) : (
                          <ArrowRight className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
                        )}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      ))}
    </>
  );
}
