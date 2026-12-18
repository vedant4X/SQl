"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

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

const DECODE_GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+";

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [decodedAccent, setDecodedAccent] = useState(SLIDES[0].headlineAccent);
  const containerRef = useRef<HTMLDivElement>(null);
  const ctaRef = useRef<HTMLAnchorElement>(null);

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

  // Kinetic text decode on accent word (finishes in ~360ms, skipped on reduced motion)
  useEffect(() => {
    const target = SLIDES[current].headlineAccent;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      setDecodedAccent(target);
      return;
    }

    let frame = 0;
    const totalFrames = 12;
    const interval = setInterval(() => {
      frame += 1;
      const revealed = Math.floor((frame / totalFrames) * target.length);
      const scrambled = target
        .split("")
        .map((ch, idx) =>
          idx < revealed
            ? ch
            : DECODE_GLYPHS[(idx * 7 + frame * 3) % DECODE_GLYPHS.length]
        )
        .join("");
      setDecodedAccent(scrambled);
      if (frame >= totalFrames) {
        clearInterval(interval);
        setDecodedAccent(target);
      }
    }, 28);

    return () => clearInterval(interval);
  }, [current]);

  const handleCtaMove = useCallback((e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!ctaRef.current) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = ctaRef.current.getBoundingClientRect();
    const dx = ((e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 5;
    const dy = ((e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 4;
    ctaRef.current.style.setProperty("--mag-x", `${dx.toFixed(1)}px`);
    ctaRef.current.style.setProperty("--mag-y", `${dy.toFixed(1)}px`);
  }, []);

  const handleCtaLeave = useCallback(() => {
    if (!ctaRef.current) return;
    ctaRef.current.style.setProperty("--mag-x", "0px");
    ctaRef.current.style.setProperty("--mag-y", "0px");
  }, []);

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
      {/* Right Edge Progress Indicator */}
      <div
        aria-hidden="true"
        className="hidden md:block absolute right-0 top-1/4 bottom-1/4 w-[2px] bg-border overflow-hidden"
      >
        <div
          className="w-full bg-gold transition-transform duration-500 ease-out"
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
          <span className="text-[12px] font-semibold tracking-widest text-gold-ink uppercase font-mono">
            {slide.eyebrow}
          </span>
          <span className="h-[1px] w-16 bg-border" />
        </div>

        {/* Headline (always visible at rest; static aria-label preserves exact screen-reader text) */}
        <div className="overflow-hidden mb-6">
          <h1
            aria-label={`${slide.headlineFirst} ${slide.headlineAccent}${slide.headlineRest}`}
            className="text-4xl sm:text-ios-display md:text-7xl font-bold text-text tracking-tight leading-[1.08]"
          >
            <span className="block">
              {slide.headlineFirst}{" "}
              <span data-decode className="text-accent">
                {decodedAccent}
              </span>
              {slide.headlineRest}
            </span>
          </h1>
        </div>

        {/* Subhead */}
        <p className="text-lg md:text-xl text-text-muted max-w-2xl leading-relaxed mb-10">
          {slide.subhead}
        </p>

        <Link
          ref={ctaRef}
          href="/curriculum"
          onMouseMove={handleCtaMove}
          onMouseLeave={handleCtaLeave}
          className="dd-btn dd-magnetic btn-sweep px-8 py-3.5 rounded-full bg-accent text-on-accent font-semibold text-base inline-flex items-center justify-center focus-ring shadow-lg"
        >
          Start practicing
        </Link>
      </div>

      {/* Bottom Bar */}
      <div className="pt-12 flex items-center justify-between border-t border-border mt-8">
        <div className="flex items-center gap-4 text-xs font-medium text-text-muted">
          <span>Scroll to explore</span>
          <span className="w-12 h-[1px] bg-border" />
        </div>

        <div className="flex items-center gap-4">
          <span className="text-sm font-mono text-text-muted tracking-wider" aria-live="polite">
            0{current + 1} — 0{SLIDES.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous slide"
              className="w-9 h-9 rounded-full border border-line-ctl flex items-center justify-center text-text hover:border-accent hover:text-accent transition-colors focus-ring"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next slide"
              className="w-9 h-9 rounded-full border border-line-ctl flex items-center justify-center text-text hover:border-accent hover:text-accent transition-colors focus-ring"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
