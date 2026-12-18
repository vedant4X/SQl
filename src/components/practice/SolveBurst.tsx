"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";

interface Particle {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
}

export function SolveBurst({ onComplete }: { onComplete?: () => void }) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(media.matches);

    if (!media.matches) {
      const colors = [
        "rgb(var(--green-rgb))",
        "rgb(var(--gold-rgb))",
        "rgb(var(--fg-rgb))",
      ];
      const newParticles: Particle[] = [];

      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * 2 * Math.PI + (Math.random() - 0.5) * 0.3;
        const distance = 80 + Math.random() * 120;
        newParticles.push({
          id: i,
          x: Math.cos(angle) * distance,
          y: Math.sin(angle) * distance,
          size: 6 + Math.random() * 8,
          color: colors[i % colors.length],
          delay: Math.random() * 0.1,
        });
      }
      setParticles(newParticles);
    }

    const timer = setTimeout(() => {
      onComplete?.();
    }, 1200);

    return () => clearTimeout(timer);
  }, [onComplete]);

  if (reducedMotion) {
    return (
      <div
        data-testid="solve-burst-reduced"
        className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center bg-[var(--backdrop-scrim)]"
      >
        <div className="bg-bg border-2 border-green text-fg px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3">
          <CheckCircle2 className="w-8 h-8 text-green" />
          <div>
            <div className="font-bold text-lg text-green">Solved!</div>
            <div className="text-sm text-muted">All test cases passed</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="solve-burst"
      className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center overflow-hidden"
    >
      {/* Expanding Doomsday shockwave ring */}
      <div className="dd-burst" aria-hidden="true" />

      <div className="relative flex items-center justify-center">
        {/* Central Burst Icon */}
        <div className="animate-scale-in flex items-center justify-center w-20 h-20 rounded-full bg-green/20 border-2 border-gold shadow-lg text-green">
          <Sparkles className="w-10 h-10 animate-spin" style={{ animationDuration: "3s" }} />
        </div>

        {/* 24 Particles */}
        {particles.map((p) => (
          <span
            key={p.id}
            className="absolute rounded-full pointer-events-none"
            style={{
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              boxShadow: `0 0 10px ${p.color}`,
              transform: `translate(${p.x}px, ${p.y}px)`,
              opacity: 0,
              transition: "transform 0.8s cubic-bezier(0.1, 0.9, 0.2, 1), opacity 0.8s ease-out",
              transitionDelay: `${p.delay}s`,
            }}
            ref={(el) => {
              if (el) {
                requestAnimationFrame(() => {
                  el.style.opacity = "1";
                  requestAnimationFrame(() => {
                    el.style.opacity = "0";
                  });
                });
              }
            }}
          />
        ))}
      </div>
    </div>
  );
}
