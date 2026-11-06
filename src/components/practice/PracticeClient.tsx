"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  CheckCircle2,
  Database,
} from "lucide-react";
import { SqlEditor } from "@/components/editor/SqlEditor";
import { ResultsPanel, RunResult, SubmitResult } from "@/components/practice/ResultsPanel";
import { SchemaExplorer, TableMeta } from "@/components/practice/SchemaExplorer";
import { HintSolutionModal } from "@/components/practice/HintSolutionModal";
import { GuestSubmitModal } from "@/components/practice/GuestSubmitModal";
import { SolveBurst } from "@/components/practice/SolveBurst";
import { playSolveChime } from "@/lib/audio/chime";

export interface PracticeClientProps {
  question: {
    slug: string;
    title: string;
    topicSlug: string;
    level: number;
    difficulty: "easy" | "medium" | "hard";
    dataset: string;
    descriptionMarkdown: string;
    starterQuery: string;
    hints: string[];
  };
  tables: TableMeta[];
  initialDraft?: string | null;
  initialProgress?: {
    status: "attempted" | "solved";
    attempts: number;
    hintsUsed: number;
    solutionViewed: boolean;
    lastSolvedQuery?: string | null;
    bestRuntimeMs?: number | null;
    referenceQuery?: string;
    solutionExplanation?: string;
  } | null;
  user: {
    id: string;
    displayName: string;
  } | null;
}

export function PracticeClient({
  question,
  tables,
  initialDraft,
  initialProgress,
  user,
}: PracticeClientProps) {
  // Query text: prioritize saved draft, then initialProgress last solved query, then starter query
  const [query, setQuery] = useState<string>(() => {
    if (typeof window !== "undefined" && !user) {
      const local = localStorage.getItem(`quro_draft_${question.slug}`);
      if (local) return local;
    }
    return initialDraft || initialProgress?.lastSolvedQuery || question.starterQuery;
  });

  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [submitResult, setSubmitResult] = useState<SubmitResult | null>(null);
  const [lastAction, setLastAction] = useState<"run" | "submit" | null>(null);

  const [showBurst, setShowBurst] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [isSolved, setIsSolved] = useState(initialProgress?.status === "solved");
  const [mobileTab, setMobileTab] = useState<"problem" | "editor" | "schema">("editor");
  const [showSchemaDrawer, setShowSchemaDrawer] = useState(false);

  // Autosave draft debounced (1500ms)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const saveDraft = useCallback(
    (draft: string) => {
      if (!user) {
        if (typeof window !== "undefined") {
          localStorage.setItem(`quro_draft_${question.slug}`, draft);
        }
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
    } catch {
      setRunResult({
        success: false,
        error: { code: "NETWORK_ERROR", message: "Failed to connect to practice judge." },
      });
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
        setIsSolved(true);
        setShowBurst(true);
        playSolveChime();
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
    } finally {
      setIsSubmitting(false);
      setMobileTab("editor");
    }
  };

  const handleReset = () => {
    setQuery(question.starterQuery);
    saveDraft(question.starterQuery);
  };

  return (
    <div className="flex-1 flex flex-col h-[calc(100vh-64px)] overflow-hidden">
      {/* Top Breadcrumb & Metadata Bar */}
      <div className="flex items-center justify-between px-4 py-2 bg-surface border-b border-border text-sm flex-shrink-0">
        <div className="flex items-center gap-3">
          <Link
            href={`/curriculum/${question.topicSlug}`}
            className="flex items-center gap-1 text-xs text-foreground/60 hover:text-foreground p-1 rounded hover:bg-surface-muted transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back to Topic</span>
          </Link>

          <div className="h-4 w-px bg-border" />

          <div className="flex items-center gap-2">
            <span className="text-xs uppercase font-mono px-2 py-0.5 rounded bg-primary-500/10 text-primary-500 font-bold border border-primary-500/20">
              Level {question.level}
            </span>
            <h1 className="font-semibold text-foreground text-sm truncate max-w-[200px] sm:max-w-md">
              {question.title}
            </h1>
            {isSolved && (
              <span className="flex items-center gap-1 text-xs text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Solved
              </span>
            )}
          </div>
        </div>

        {/* Tablet Schema Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSchemaDrawer(!showSchemaDrawer)}
            className="hidden md:flex lg:hidden items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-surface border border-border text-foreground hover:bg-surface-muted"
          >
            <Database className="w-3.5 h-3.5 text-primary-500" />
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
              ? "border-primary-500 text-primary-500"
              : "border-transparent text-foreground/60"
          }`}
        >
          Problem & Hints
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("editor")}
          className={`flex-1 py-2 text-center border-b-2 transition-colors ${
            mobileTab === "editor"
              ? "border-primary-500 text-primary-500"
              : "border-transparent text-foreground/60"
          }`}
        >
          Editor & Results
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("schema")}
          className={`flex-1 py-2 text-center border-b-2 transition-colors ${
            mobileTab === "schema"
              ? "border-primary-500 text-primary-500"
              : "border-transparent text-foreground/60"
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
            <div className="flex items-center justify-between pb-2 border-b border-border/60">
              <span className="text-xs font-mono uppercase text-foreground/50">
                Dataset: {question.dataset}
              </span>
              <span
                className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                  question.difficulty === "easy"
                    ? "text-emerald-400 bg-emerald-500/10"
                    : question.difficulty === "medium"
                    ? "text-amber-400 bg-amber-500/10"
                    : "text-rose-400 bg-rose-500/10"
                }`}
              >
                {question.difficulty}
              </span>
            </div>

            <div className="prose prose-invert prose-sm max-w-none text-foreground/90 leading-relaxed font-sans text-sm whitespace-pre-wrap">
              {question.descriptionMarkdown}
            </div>
          </div>

          {/* Hints & Solution Card */}
          <HintSolutionModal
            questionSlug={question.slug}
            hints={question.hints}
            initialHintsUsed={initialProgress?.hintsUsed || 0}
            initialSolutionViewed={initialProgress?.solutionViewed || false}
            initialReferenceQuery={initialProgress?.referenceQuery}
            initialSolutionExplanation={initialProgress?.solutionExplanation}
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
            />
          </div>

          <div className="h-[280px] flex-shrink-0">
            <ResultsPanel
              runResult={runResult}
              submitResult={submitResult}
              lastAction={lastAction}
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
        <div className="fixed inset-0 z-40 lg:hidden flex justify-end bg-black/60 backdrop-blur-sm">
          <div className="w-[340px] max-w-full h-full bg-surface border-l border-border p-3 shadow-2xl flex flex-col">
            <div className="flex justify-end pb-2">
              <button
                type="button"
                onClick={() => setShowSchemaDrawer(false)}
                className="px-2 py-1 text-xs font-semibold rounded bg-surface-muted text-foreground"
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
      {showBurst && <SolveBurst onComplete={() => setShowBurst(false)} />}

      {/* Guest Submit Auth Modal */}
      <GuestSubmitModal
        isOpen={showGuestModal}
        onClose={() => setShowGuestModal(false)}
      />
    </div>
  );
}
