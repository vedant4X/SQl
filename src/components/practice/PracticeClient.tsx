"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Database,
} from "lucide-react";
import type { NextQuestionRef } from "@/server/curriculum/catalog";
import { SqlEditor } from "@/components/editor/SqlEditor";
import { ResultsPanel, RunResult, SubmitResult } from "@/components/practice/ResultsPanel";
import { SchemaExplorer, TableMeta } from "@/components/practice/SchemaExplorer";
import { HintSolutionModal } from "@/components/practice/HintSolutionModal";
import { GuestSubmitModal } from "@/components/practice/GuestSubmitModal";
import { SolveBurst } from "@/components/practice/SolveBurst";
import { playSolveChime } from "@/lib/audio/chime";
import { readLocalQuestionDraft, writeLocalQuestionDraft } from "@/lib/drafts";

export interface PracticeClientProps {
  question: {
    slug: string;
    title: string;
    problemNumber: number;
    topicSlug: string;
    level: number;
    difficulty: "easy" | "medium" | "hard";
    dataset: string;
    descriptionMarkdown: string;
    starterQuery: string;
    interviewLabel?: string;
  };
  tables: TableMeta[];
  nextQuestion?: NextQuestionRef | null;
  initialDraft?: string | null;
  initialSaved?: boolean;
  initialProgress?: {
    status: "attempted" | "solved";
    attempts: number;
    hintsUsed: number;
    solutionViewed: boolean;
    lastSolvedQuery?: string | null;
    bestRuntimeMs?: number | null;
  } | null;
  user: {
    id: string;
    displayName: string;
  } | null;
}

export function PracticeClient({
  question,
  tables,
  nextQuestion = null,
  initialDraft,
  initialSaved = false,
  initialProgress,
  user,
}: PracticeClientProps) {
  // Query text: initialize cleanly from SSR props so hydration matches, then restore guest localStorage on mount
  const [query, setQuery] = useState<string>(
    () => initialDraft || initialProgress?.lastSolvedQuery || question.starterQuery
  );

  useEffect(() => {
    if (user) return;
    const local = readLocalQuestionDraft(question.slug);
    if (local) {
      setQuery(local.text);
    }
  }, [question.slug, user]);

  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const [lastAction, setLastAction] = useState<"run" | "submit" | null>(null);

  const [showBurst, setShowBurst] = useState(false);
  const [flickerKey, setFlickerKey] = useState(0);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [isSolved, setIsSolved] = useState(initialProgress?.status === "solved");
  const [isSaved, setIsSaved] = useState(initialSaved);
  const [isSavingBookmark, setIsSavingBookmark] = useState(false);
  const [mobileTab, setMobileTab] = useState<"problem" | "editor" | "schema">("editor");
  const [showSchemaDrawer, setShowSchemaDrawer] = useState(false);

  const allTestsPassedOnSubmit = Boolean(
    submitResult &&
      submitResult.verdict === "correct" &&
      submitResult.total > 0 &&
      submitResult.passed === submitResult.total
  );

  // Autosave draft debounced (1500ms)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const saveDraft = useCallback(
    (draft: string) => {
      if (!user) {
        writeLocalQuestionDraft(question.slug, draft);
        return;
      }

      fetch(`/api/questions/${question.slug}/draft`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftText: draft }),
      }).catch(() => {});
    },
    [question.slug, user]
  );

  const handleQueryChange = (val: string) => {
    setQuery(val);
    if (!user) {
      // Persist guest edits immediately with timestamp so rapid navigation to /login merges cleanly
      writeLocalQuestionDraft(question.slug, val);
      return;
    }
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => {
      saveDraft(val);
    }, 1500);
  };

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, []);

  // Run against sample
  const handleRun = async () => {
    setIsRunning(true);
    setLastAction("run");
    setRunResult(null);

    try {
      const res = await fetch(`/api/questions/${question.slug}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });

      const data = await res.json();
      setRunResult(data);
      if (!data.success) {
        setFlickerKey((k) => k + 1);
      }
    } catch {
      setRunResult({
        success: false,
        error: { code: "NETWORK_ERROR", message: "Failed to connect to practice judge." },
      });
      setFlickerKey((k) => k + 1);
    } finally {
      setIsRunning(false);
      // Auto switch to editor/output on mobile
      setMobileTab("editor");
    }
  };

  // Submit against all 3 test cases
  const handleSubmit = async () => {
    if (!user) {
      setShowGuestModal(true);
      return;
    }

    setIsSubmitting(true);
    setLastAction("submit");
    setSubmitResult(null);

    const submissionId = crypto.randomUUID();

    try {
      const res = await fetch(`/api/questions/${question.slug}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, submissionId }),
      });

      if (res.status === 401) {
        setShowGuestModal(true);
        return;
      }

      const data = await res.json();
      setSubmitResult(data);

      if (data.verdict === "correct") {
        if (saveTimeoutRef.current) {
          clearTimeout(saveTimeoutRef.current);
          saveTimeoutRef.current = null;
        }
        setIsSolved(true);
        setShowBurst(true);
        playSolveChime();
      } else {
        setFlickerKey((k) => k + 1);
      }
    } catch {
      setSubmitResult({
        verdict: "error",
        passed: 0,
        total: 3,
        runtimeMs: 0,
        error: { code: "NETWORK_ERROR", message: "Failed to submit query to practice judge." },
        xpAwarded: 0,
      });
      setFlickerKey((k) => k + 1);
    } finally {
      setIsSubmitting(false);
      setMobileTab("editor");
    }
  };

  const handleReset = () => {
    setQuery(question.starterQuery);
    saveDraft(question.starterQuery);
  };

  const handleToggleSave = async () => {
    if (!user) {
      setShowGuestModal(true);
      return;
    }
    if (isSavingBookmark) return;
    setIsSavingBookmark(true);
    try {
      const res = await fetch(`/api/questions/${question.slug}/save`, {
        method: isSaved ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.status === 401) {
        setShowGuestModal(true);
        return;
      }
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (typeof data?.saved === "boolean") {
          setIsSaved(data.saved);
        } else {
          setIsSaved(!isSaved);
        }
      }
    } finally {
      setIsSavingBookmark(false);
    }
  };

  const isInterview = Boolean(question.interviewLabel);
  const sectionHref = isInterview ? "/interview" : "/curriculum";
  const numberPrefix = isInterview ? "Q" : "#";

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-64px)] overflow-hidden">
      {/* Top Breadcrumb & Metadata Bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-surface border-b border-border text-sm flex-shrink-0">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <Link
            href={isInterview ? sectionHref : `/curriculum/${question.topicSlug}`}
            aria-label={isInterview ? "Back to interview questions" : "Back to topic questions"}
            className="flex items-center gap-1 text-xs text-text-muted hover:text-text p-1 rounded hover:bg-surface-raised transition-colors focus-ring"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span className="hidden whitespace-nowrap sm:inline">{isInterview ? "Back to Interview" : "Back to Topic"}</span>
          </Link>

          <div className="h-4 w-px bg-border" />

          <div className="flex min-w-0 flex-wrap items-center gap-1 sm:gap-2">
            <span className="text-xs whitespace-nowrap uppercase font-mono px-2 py-0.5 rounded bg-accent text-on-accent font-bold border border-accent">
              {isInterview ? "Interview · " + question.interviewLabel : "Level " + question.level}
            </span>
            <h1 className="font-semibold text-text text-sm min-w-0 truncate max-w-full sm:max-w-lg">
              <span data-testid="practice-problem-number" className="font-mono font-semibold text-accent-ink mr-1.5">
                {numberPrefix}{question.problemNumber}
              </span>{" "}
              {question.title}
            </h1>
            {isSolved && (
              <span className="flex items-center gap-1 text-xs bg-accent text-on-accent px-2 py-0.5 rounded border border-accent font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Solved
              </span>
            )}
          </div>
        </div>

        {/* Bookmark, Next Problem (gated on passing submit), & Tablet Schema Toggle */}
        <div className="flex shrink-0 items-center gap-2">
          {allTestsPassedOnSubmit && (
            nextQuestion ? (
              <Link
                href={`/practice/${nextQuestion.slug}`}
                data-testid="next-problem-btn"
                title={`Next problem: ${numberPrefix}${nextQuestion.problemNumber} ${nextQuestion.title}`}
                className="flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg bg-accent text-on-accent border border-accent hover:opacity-90 transition-opacity focus-ring"
              >
                <span>Next Problem</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href={sectionHref}
                data-testid="next-problem-btn"
                className="flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg bg-accent text-on-accent border border-accent hover:opacity-90 transition-opacity focus-ring"
              >
                <span>{isInterview ? "Interview" : "Curriculum"}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )
          )}

          <button
            type="button"
            data-testid="practice-bookmark-btn"
            aria-pressed={isSaved}
            disabled={isSavingBookmark}
            onClick={handleToggleSave}
            className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors focus-ring disabled:opacity-50 ${
              isSaved
                ? "bg-accent text-on-accent border-accent font-semibold"
                : "bg-surface border-border text-text hover:bg-surface-raised hover:border-accent/50"
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : "text-accent-ink"}`} aria-hidden="true" />
            <span>{isSaved ? "Saved" : "Save"}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSchemaDrawer(!showSchemaDrawer)}
            className="hidden md:flex lg:hidden items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-surface border border-border text-text hover:bg-surface-raised focus-ring"
          >
            <Database className="w-3.5 h-3.5 text-accent-ink" />
            <span>Schema</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Navigation (< 768px) */}
      <div className="flex md:hidden border-b border-border bg-surface text-xs font-semibold">
        <button
          type="button"
          onClick={() => setMobileTab("problem")}
          className={`flex-1 py-2 text-center border-b-2 transition-colors ${
            mobileTab === "problem"
              ? "border-accent text-accent-ink"
              : "border-transparent text-text-muted"
          }`}
        >
          Problem & Hints
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-2 text-center border-b-2 transition-colors ${
            mobileTab === "editor"
              ? "border-accent text-accent-ink"
              : "border-transparent text-text-muted"
          }`}
        >
          Editor & Results
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("schema")}
          className={`flex-1 py-2 text-center border-b-2 transition-colors ${
            mobileTab === "schema"
              ? "border-accent text-accent-ink"
              : "border-transparent text-text-muted"
          }`}
        >
          Schema
        </button>
      </div>

      {/* Main 3-Column Workspace */}
      <div className="flex-1 flex overflow-hidden p-3 gap-3">
        {/* Column 1: Problem Description & Hints (Desktop 30%, hidden on mobile if not active tab) */}
        <div
          className={`w-full md:w-[320px] lg:w-[380px] xl:w-[420px] flex flex-col gap-3 overflow-y-auto flex-shrink-0 ${
            mobileTab === "problem" ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Problem Card */}
          <div className="border border-border rounded-xl bg-surface p-4 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <span className="text-xs font-mono uppercase text-text-muted">
                Dataset: {question.dataset}
              </span>
              <span
                className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                  question.difficulty === "easy"
                    ? "bg-surface-raised border border-border text-text"
                    : question.difficulty === "medium"
                    ? "text-accent-ink bg-surface-raised border border-accent/30"
                    : "bg-accent text-on-accent"
                }`}
              >
                {question.difficulty}
              </span>
            </div>

            <div className="prose prose-invert prose-sm max-w-none text-text leading-relaxed font-sans text-sm whitespace-pre-wrap">
              {question.descriptionMarkdown}
            </div>
            {isInterview && (
              <Link href={"/notes/" + question.topicSlug} className="inline-block rounded text-sm font-medium text-accent-ink hover:underline focus-ring">
                Read the pattern note
              </Link>
            )}
          </div>

          {/* Hints & Solution Card */}
          <HintSolutionModal
            questionSlug={question.slug}
            initialHintsUsed={initialProgress?.hintsUsed || 0}
            initialSolutionViewed={initialProgress?.solutionViewed || false}
            isGuest={!user}
            onRequireAuth={() => setShowGuestModal(true)}
          />
        </div>

        {/* Column 2: Editor & Results (Desktop 45%, flex-1) */}
        <div
          className={`flex-1 flex flex-col gap-3 min-w-0 overflow-hidden ${
            mobileTab === "editor" ? "flex" : "hidden md:flex"
          }`}
        >
          <div className="flex-1 min-h-[260px]">
            <SqlEditor
              value={query}
              onChange={handleQueryChange}
              onRun={handleRun}
              onSubmit={handleSubmit}
              onReset={handleReset}
              isRunning={isRunning}
              isSubmitting={isSubmitting}
              flickerKey={flickerKey}
            />
          </div>

          <div className="h-[280px] flex-shrink-0">
            <ResultsPanel
              runResult={runResult}
              submitResult={submitResult}
              lastAction={lastAction}
              nextQuestion={nextQuestion}
              questionNumber={question.problemNumber}
              isInterview={isInterview}
              questionTitle={question.title}
              isExecuting={isRunning || isSubmitting}
            />
          </div>
        </div>

        {/* Column 3: Schema Explorer (Desktop 25%, 280px, drawer on tablet) */}
        <div
          className={`w-[280px] lg:w-[320px] flex-col flex-shrink-0 ${
            mobileTab === "schema"
              ? "flex w-full"
              : "hidden lg:flex"
          }`}
        >
          <SchemaExplorer
            dataset={question.dataset}
            tables={tables}
            questionSlug={question.slug}
          />
        </div>
      </div>

      {/* Tablet Slide-out Schema Drawer */}
      {showSchemaDrawer && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex justify-end bg-[var(--backdrop-scrim)] backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSchemaDrawer(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Database schema"
            className="w-[340px] max-w-full h-full bg-bg text-text border-l border-border p-3 shadow-2xl flex flex-col"
          >
            <div className="flex justify-end pb-2">
              <button
                type="button"
                onClick={() => setShowSchemaDrawer(false)}
                className="px-2 py-1 text-xs font-semibold rounded bg-surface-raised text-text border border-border focus-ring"
              >
                Close Drawer
              </button>
            </div>
            <div className="flex-1 overflow-hidden">
              <SchemaExplorer
                dataset={question.dataset}
                tables={tables}
                questionSlug={question.slug}
              />
            </div>
          </div>
        </div>
      )}

      {/* Solve Burst Animation */}
      {showBurst && (
        <SolveBurst
          problemNumber={question.problemNumber}
          numberPrefix={numberPrefix}
          onComplete={() => setShowBurst(false)}
        />
      )}

      {/* Guest Submit Auth Modal */}
      <GuestSubmitModal
        isOpen={showGuestModal}
        onClose={() => setShowGuestModal(false)}
      />
    </div>
  );
}
