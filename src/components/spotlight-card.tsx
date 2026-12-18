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
          const rx = rect.height > 0 ? ((0.5 - y / rect.height) * 4.5).toFixed(2) : "0";
          const ry = rect.width > 0 ? ((x / rect.width - 0.5) * 4.5).toFixed(2) : "0";
          cardRef.current.style.setProperty("--mx", `${x}px`);
          cardRef.current.style.setProperty("--my", `${y}px`);
          cardRef.current.style.setProperty("--rx", `${rx}deg`);
          cardRef.current.style.setProperty("--ry", `${ry}deg`);
        }
        tickingRef.current = false;
      });
    },
    [isFinePointer]
  );

  const handleMouseLeave = useCallback(() => {
    if (!cardRef.current) return;
    cardRef.current.style.setProperty("--rx", "0deg");
    cardRef.current.style.setProperty("--ry", "0deg");
  }, []);

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`dd-card dd-tilt dd-prism-edge rounded-card p-6 transition-colors hover:border-green/50 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
