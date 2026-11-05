"use client";

import { useRef, useCallback, useState, useEffect } from "react";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
}

export function SpotlightCard({
  children,
  className = "",
  ...props
}: SpotlightCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isFinePointer, setIsFinePointer] = useState(false);
  const tickingRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setIsFinePointer(mq.matches);

    const handler = (e: MediaQueryListEvent) => setIsFinePointer(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!isFinePointer || !cardRef.current || tickingRef.current) return;

      const clientX = e.clientX;
      const clientY = e.clientY;

      tickingRef.current = true;
      requestAnimationFrame(() => {
        if (cardRef.current) {
          const rect = cardRef.current.getBoundingClientRect();
          const x = clientX - rect.left;
          const y = clientY - rect.top;
          cardRef.current.style.setProperty("--mx", `${x}px`);
          cardRef.current.style.setProperty("--my", `${y}px`);
        }
        tickingRef.current = false;
      });
    },
    [isFinePointer]
  );

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      className={`relative overflow-hidden rounded-card bg-surface border border-border p-6 transition-colors ${className}`}
      style={
        isFinePointer
          ? {
              backgroundImage:
                "radial-gradient(400px circle at var(--mx, -500px) var(--my, -500px), rgb(var(--color-sun-rgb) / 0.08), transparent 80%)",
            }
          : undefined
      }
      {...props}
    >
      {children}
    </div>
  );
}
