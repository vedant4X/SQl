"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { GlassSurface } from "@/components/ui/glass-surface";

interface SlideData {
  id: string;
  eyebrow: string;
  headlineFirst: string;
  headlineAccent: string;
  headlineRest: string;
  subhead: string;
}

const SLIDES: SlideData[] = [
  {
    id: "01",
    eyebrow: "LEARN • PRACTICE • MASTER",
    headlineFirst: "Practice SQL Until It",
    headlineAccent: "Clicks",
    headlineRest: ".",
    subhead:
      "Write real MySQL queries against real datasets. Get graded on hidden test data, not just the example output.",
  },
  {
    id: "02",
    eyebrow: "DETERMINISTIC GRADING ENGINE",
    headlineFirst: "Tested Beyond Example",
    headlineAccent: "Rows",
    headlineRest: ".",
    subhead:
      "Every submission executes against hidden test variants designed with NULL edge cases, ties, and boundary dates.",
  },
  {
    id: "03",
    eyebrow: "REAL-WORLD RELATIONAL SCHEMAS",
    headlineFirst: "Fifteen Industry",
    headlineAccent: "Datasets",
    headlineRest: ".",
    subhead:
      "Query actual enterprise tables across banking, healthcare, retail, airlines, and finance. Zero mocks.",
  },
];

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const nextSlide = useCallback(() => {
    setCurrent((prev) => (prev + 1) % SLIDES.length);
  }, []);

  const prevSlide = useCallback(() => {
    setCurrent((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion || isPaused) {
      return;
    }

    const timer = setInterval(() => {
      nextSlide();
    }, 7000);

    return () => clearInterval(timer);
  }, [isPaused, nextSlide]);

  const slide = SLIDES[current];

  return (
    <div
      ref={containerRef}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="relative z-10 w-full min-h-[calc(100vh-80px)] flex flex-col justify-between py-8 md:py-12"
    >
      {/* Right Edge Sun Progress Indicator (12) */}
      <div
        aria-hidden="true"
        className="hidden md:block absolute right-0 top-1/4 bottom-1/4 w-[2px] bg-border overflow-hidden"
      >
        <div
          className="w-full bg-accent transition-transform duration-500 ease-out"
          style={{
            height: "33.33%",
            transform: `translate3d(0, ${current * 100}%, 0)`,
          }}
        />
      </div>

      {/* Main Content Area */}
      <div className="max-w-4xl pt-8 md:pt-16">
        {/* Eyebrow */}
        <div className="flex items-center gap-4 mb-6">
          <span className="text-[12px] font-semibold tracking-widest text-text-muted uppercase">
            {slide.eyebrow}
          </span>
          <span className="h-[1px] w-16 bg-border" />
        </div>

        {/* Headline with iOS Display Scale & Mask Reveal */}
        <div className="overflow-hidden mb-6">
          <h1 className="text-4xl sm:text-ios-display md:text-7xl font-bold text-text tracking-tight leading-[1.08]">
            <span className="block">
              {slide.headlineFirst}{" "}
              <span className="text-accent">{slide.headlineAccent}</span>
              {slide.headlineRest}
            </span>
          </h1>
        </div>

        {/* Subhead (18px, cloud at 70%, 2 lines max) */}
        <p className="text-lg md:text-xl text-text-muted max-w-2xl leading-relaxed mb-10">
          {slide.subhead}
        </p>

        {/* Buttons (12 & 14.1) */}
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/curriculum"
            className="btn-sweep px-8 py-3.5 rounded-full bg-accent text-on-accent font-medium text-base inline-flex items-center justify-center focus-ring shadow-lg"
          >
            Start practicing
          </Link>
          <Link
            href="/practice/employee-salaries-above-average"
            className="group rounded-full focus-ring inline-flex"
          >
            <GlassSurface
              interactive
              backdropBlur
              className="px-6 py-3.5 !rounded-full text-text inline-flex items-center gap-3 text-base font-medium"
            >
              <span className="w-8 h-8 rounded-full border border-border group-hover:border-accent flex items-center justify-center text-accent transition-colors">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
              </span>
              <span>Try a sample question</span>
            </GlassSurface>
          </Link>
        </div>
      </div>

      {/* Bottom Bar (12) */}
      <div className="pt-12 flex items-center justify-between border-t border-border mt-8">
        {/* Left: Scroll to explore */}
        <div className="flex items-center gap-4 text-xs font-medium text-text-muted">
          <span>Scroll to explore</span>
          <span className="w-12 h-[1px] bg-border" />
        </div>

        {/* Right: Slide Counter & Controls */}
        <div className="flex items-center gap-4">
          <span className="text-sm font-mono text-text-muted tracking-wider" aria-live="polite">
            0{current + 1} — 0{SLIDES.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="w-9 h-9 rounded-full border border-border flex items-center justify-center text-text hover:border-accent hover:text-accent transition-colors focus-ring"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="w-9 h-9 rounded-full border border-border flex items-center justify-center text-text hover:border-accent hover:text-accent transition-colors focus-ring"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
