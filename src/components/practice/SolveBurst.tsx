"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

export function SolveBurst({
  problemNumber,
  numberPrefix = "#",
  onComplete,
}: {
  problemNumber?: number;
  numberPrefix?: string;
  onComplete?: () => void;
}) {
  const callback = useRef(onComplete);
  const [still, setStill] = useState(true);
  useEffect(() => {
    callback.current = onComplete;
  }, [onComplete]);
  useEffect(() => {
    setStill(matchMedia("(prefers-reduced-motion: reduce)").matches);
    const timer = window.setTimeout(() => callback.current?.(), 1200);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      role="status"
      data-testid={still ? "solve-burst-reduced" : "solve-burst"}
      className="solved pointer-events-none fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-card bg-green text-on-green px-4 py-3 font-semibold"
    >
      <Check aria-hidden="true" size={20} />{" "}
      {problemNumber != null ? `${numberPrefix}${problemNumber} — All tests passed` : "All tests passed"}
    </div>
  );
}
