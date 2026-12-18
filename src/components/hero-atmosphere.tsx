"use client";

import dynamic from "next/dynamic";

const HeroEmbers = dynamic(
  () => import("@/components/hero-embers").then((m) => m.HeroEmbers),
  { ssr: false }
);

export function HeroAtmosphere() {
  return (
    <div aria-hidden="true" className="absolute inset-0 pointer-events-none select-none overflow-hidden z-0">
      {/* Subtle geometric coordinate grid */}
      <div className="dd-sigil-grid absolute inset-0" />

      {/* Original geometric runic circuit sigil (SVG stroke draw on load) */}
      <svg
        viewBox="0 0 420 420"
        className="dd-rune absolute -right-16 top-12 w-[360px] h-[360px] md:w-[460px] md:h-[460px] opacity-25"
      >
        <polygon
          pathLength={1}
          points="210,24 342,78 396,210 342,342 210,396 78,342 24,210 78,78"
        />
        <polygon
          pathLength={1}
          points="210,64 313,107 356,210 313,313 210,356 107,313 64,210 107,107"
        />
        <circle pathLength={1} cx="210" cy="210" r="88" />
        <line pathLength={1} x1="210" y1="24" x2="210" y2="396" />
        <line pathLength={1} x1="24" y1="210" x2="396" y2="210" />
      </svg>

      {/* Lazy-loaded ember particle canvas */}
      <HeroEmbers />
    </div>
  );
}
