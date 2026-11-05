"use client";

import { useEffect, useRef } from "react";

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  staggerMs?: number;
}

export function ScrollReveal({
  children,
  className = "",
  staggerMs = 80,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    // Elements with .reveal-init inside container
    const targets = el.querySelectorAll<HTMLElement>(".reveal-init");
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            targets.forEach((target, index) => {
              setTimeout(() => {
                target.classList.add("reveal-visible");
              }, index * staggerMs);
            });
            observer.disconnect();
          }
        });
      },
      {
        threshold: 0.15,
        rootMargin: "0px 0px -40px 0px",
      }
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, [staggerMs]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
