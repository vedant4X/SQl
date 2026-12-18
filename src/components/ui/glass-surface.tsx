"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

interface GlassSurfaceProps extends React.HTMLAttributes<HTMLElement> {
  children: React.ReactNode;
  as?: "div" | "section" | "article" | "header" | "nav";
  variant?: "default" | "accent";
  interactive?: boolean;
  /** Keep backdrop-filter layers <= 3 per viewport: enable blur only for focal headers/toolbars. */
  backdropBlur?: boolean;
  className?: string;
}

let svgMounted = false;

function ensureLensSvgMounted() {
  if (svgMounted || typeof document === "undefined") return;
  if (document.getElementById("quro-glass-lens")) {
    svgMounted = true;
    return;
  }

  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.style.position = "absolute";
  svg.style.width = "0";
  svg.style.height = "0";
  svg.style.pointerEvents = "none";
  svg.innerHTML = `
    <defs>
      <filter id="quro-glass-lens" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.015" numOctaves="2" seed="7" result="noise" />
        <feDisplacementMap in="SourceGraphic" in2="noise" scale="6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </defs>
  `;
  document.body.appendChild(svg);
  svgMounted = true;
}

export function GlassSurface({
  children,
  as = "div",
  variant = "default",
  interactive = false,
  backdropBlur = false,
  className = "",
  onMouseMove,
  onMouseLeave,
  ...props
}: GlassSurfaceProps) {
  const ref = useRef<HTMLElement | null>(null);
  const tickingRef = useRef(false);
  const [lensSupported, setLensSupported] = useState(false);

  useEffect(() => {
    if (!interactive) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (!fine) return;

    const supportsUrlFilter =
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("backdrop-filter", "url(#quro-glass-lens)");

    if (supportsUrlFilter) {
      ensureLensSvgMounted();
      setLensSupported(true);
    }
  }, [interactive]);

  const handlePointerMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      onMouseMove?.(e);
      if (!interactive || !ref.current || tickingRef.current) return;

      const clientX = e.clientX;
      const clientY = e.clientY;
      tickingRef.current = true;
      requestAnimationFrame(() => {
        if (ref.current) {
          const rect = ref.current.getBoundingClientRect();
          const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
          const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
          const ratio = rect.width > 0 ? 1 - x / rect.width : 0.5;
          ref.current.style.setProperty("--mx", `${x}px`);
          ref.current.style.setProperty("--my", `${y}px`);
          ref.current.style.setProperty(
            "--glass-specular-opacity",
            String((0.35 + ratio * 0.45).toFixed(2))
          );
        }
        tickingRef.current = false;
      });
    },
    [interactive, onMouseMove]
  );

  const handlePointerLeave = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      onMouseLeave?.(e);
      if (ref.current) {
        ref.current.style.setProperty("--glass-specular-opacity", "0.45");
      }
    },
    [onMouseLeave]
  );

  const classes = [
    "glass-surface",
    "rounded-glass",
    backdropBlur ? "glass-blur-layer" : "",
    variant === "accent" ? "glass-surface--accent" : "",
    interactive ? "glass-surface--interactive" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const Component = as as React.ElementType;

  return (
    <Component
      ref={ref}
      data-lens-supported={lensSupported ? "true" : undefined}
      onMouseMove={handlePointerMove}
      onMouseLeave={handlePointerLeave}
      className={classes}
      {...props}
    >
      {children}
    </Component>
  );
}
