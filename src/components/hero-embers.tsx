"use client";

import { useEffect, useRef } from "react";

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  isGold: boolean;
}

const MAX_PARTICLES = 36;

export function HeroEmbers() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let isVisible = true;
    let isDocHidden = document.hidden;

    const readColors = () => {
      const style = getComputedStyle(document.documentElement);
      const green = style.getPropertyValue("--green-rgb").trim() || "43 214 123";
      const gold = style.getPropertyValue("--gold-rgb").trim() || "255 201 40";
      return {
        green: green.split(/\s+/).join(", "),
        gold: gold.split(/\s+/).join(", "),
      };
    };

    let palette = readColors();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const embers: Ember[] = Array.from({ length: MAX_PARTICLES }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(0.25 + Math.random() * 0.55),
      r: 1 + Math.random() * 2,
      alpha: 0.2 + Math.random() * 0.55,
      isGold: idx % 4 === 0,
    }));

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (!isVisible || isDocHidden || mq.matches) {
        rafId = null;
        return;
      }

      ctx.clearRect(0, 0, width, height);

      for (const e of embers) {
        e.x += e.vx + Math.sin(e.y * 0.015) * 0.12;
        e.y += e.vy;

        if (e.y < -8) {
          e.y = height + 8;
          e.x = Math.random() * width;
        }
        if (e.x < -8) e.x = width + 8;
        if (e.x > width + 8) e.x = -8;

        const rgb = e.isGold ? palette.gold : palette.green;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${e.alpha})`;
        ctx.fill();
      }

      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (rafId === null && isVisible && !isDocHidden && !mq.matches) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        if (isVisible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0 }
    );
    observer.observe(canvas);

    const onVisibility = () => {
      isDocHidden = document.hidden;
      if (isDocHidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const themeObserver = new MutationObserver(() => {
      palette = readColors();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    const onResize = () => resize();
    window.addEventListener("resize", onResize, { passive: true });

    const onMotionChange = () => {
      if (mq.matches) {
        stopLoop();
        ctx.clearRect(0, 0, width, height);
      } else {
        startLoop();
      }
    };
    mq.addEventListener("change", onMotionChange);

    startLoop();

    return () => {
      stopLoop();
      observer.disconnect();
      themeObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="dd-embers" />;
}
