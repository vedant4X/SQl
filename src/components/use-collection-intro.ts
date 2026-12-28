"use client";

import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { pendingReturn } from "./open-disc";

const EASING_TAU_MS = 90;
const SETTLE_EPSILON = 0.0005;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

interface UseCollectionIntroOptions {
  onSpreadChange?: (spread: boolean) => void;
}

export function useCollectionIntro(
  stageRef: RefObject<HTMLDivElement | null>,
  options: UseCollectionIntroOptions = {}
) {
  const isSpreadRef = useRef(false);
  const spreadTopRef = useRef(0);
  const onSpreadChangeRef = useRef(options.onSpreadChange);
  onSpreadChangeRef.current = options.onSpreadChange;

  const scrollToSpread = useCallback((behavior: ScrollBehavior = "smooth") => {
    const stage = stageRef.current;
    const wrapper = stage?.closest("section")?.parentElement;
    if (wrapper) {
      const raw = parseFloat(getComputedStyle(wrapper, "::after").height) || 0;
      spreadTopRef.current = Math.ceil(raw) + 2;
    }
    window.scrollTo({ top: spreadTopRef.current, behavior });
  }, [stageRef]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const root = document.documentElement;
    if (!stage) return;
    stage.dataset.ready = "1";

    const section = stage.closest("section");
    const wrapper = section?.parentElement;
    if (!wrapper) return;

    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const controller = new AbortController();
    const { signal } = controller;

    let animations: Animation[] = [];
    let animatedEls: HTMLElement[] = [];
    let rafId = 0;
    let restoreFrame = 0;
    let lastTime = 0;

    const measure = () => {
      const raw = parseFloat(getComputedStyle(wrapper, "::after").height) || 0;
      const clamped = Math.max(1, Math.floor(raw));
      spreadTopRef.current = Math.ceil(raw) + 2;
      return clamped;
    };

    let travel = measure();
    let target = 0;
    let displayed = 0;

    const cancelAnimations = () => {
      if (!animations.length) return;
      for (const animation of animations) animation.cancel();
      animations = [];
      animatedEls = [];
    };

    const ensureAnimations = () => {
      const currentCases = Array.from(stage.querySelectorAll<HTMLElement>(".jewel"));
      const matchesCurrent =
        animations.length === currentCases.length &&
        currentCases.every((el, idx) => el === animatedEls[idx]);
      if (matchesCurrent) return;

      cancelAnimations();
      animations = currentCases.map((el) => {
        const animation = el.animate(
          [{ transform: "var(--stack-pose)" }, { transform: "var(--spread-pose)" }],
          { duration: 1000, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
        );
        animation.pause();
        return animation;
      });
      animatedEls = currentCases;
    };

    const applyProgress = (progress: number) => {
      if (progress >= 1 || motion.matches) {
        cancelAnimations();
        delete root.dataset.cdIntro;
        if (!isSpreadRef.current) {
          isSpreadRef.current = true;
          onSpreadChangeRef.current?.(true);
        }
        return;
      }

      if (isSpreadRef.current) {
        isSpreadRef.current = false;
        onSpreadChangeRef.current?.(false);
      }

      if (progress <= 0) {
        cancelAnimations();
        root.dataset.cdIntro = "pending";
        return;
      }

      root.dataset.cdIntro = "spreading";
      ensureAnimations();
      for (let i = 0; i < animations.length; i++) {
        const slot = Number(animatedEls[i]?.dataset.slot ?? 0);
        const delay = Math.abs(slot) * 0.055;
        const local = clamp((progress - delay) / (1 - delay), 0, 1);
        animations[i].currentTime = local * 1000;
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (motion.matches) {
        target = 1;
        displayed = 1;
        applyProgress(1);
        lastTime = 0;
        return;
      }

      const dt = lastTime ? Math.min(64, Math.max(0, now - lastTime)) : 16;
      lastTime = now;
      target = clamp(window.scrollY / travel, 0, 1);

      const alpha = 1 - Math.exp(-dt / EASING_TAU_MS);
      displayed += (target - displayed) * alpha;
      if (Math.abs(target - displayed) < SETTLE_EPSILON) {
        displayed = target;
      }

      applyProgress(displayed);

      if (displayed !== target) {
        rafId = requestAnimationFrame(tick);
      } else {
        lastTime = 0;
      }
    };

    const schedule = () => {
      if (motion.matches) {
        stopLoop();
        target = 1;
        displayed = 1;
        applyProgress(1);
        return;
      }
      target = clamp(window.scrollY / travel, 0, 1);
      if (displayed === target) return;
      if (!rafId) {
        lastTime = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const snapToScroll = () => {
      stopLoop();
      travel = measure();
      target = motion.matches ? 1 : clamp(window.scrollY / travel, 0, 1);
      displayed = target;
      stage.dataset.restoring = "";
      applyProgress(displayed);
      // Flush style synchronously while data-restoring disables CSS transitions.
      void stage.offsetWidth;
      cancelAnimationFrame(restoreFrame);
      restoreFrame = requestAnimationFrame(() => {
        delete stage.dataset.restoring;
      });
    };

    // Coming back from a topic page must land at the spread scroll position before returnDisc() measures.
    if (!motion.matches && pendingReturn()) {
      const restoreSpreadScroll = () => {
        travel = measure();
        if (window.scrollY < spreadTopRef.current) {
          window.scrollTo({ top: spreadTopRef.current, behavior: "instant" });
        }
      };
      restoreSpreadScroll();
      target = 1;
      displayed = 1;
      stage.dataset.restoring = "";
      applyProgress(1);
      void stage.offsetWidth;
      cancelAnimationFrame(restoreFrame);
      restoreFrame = requestAnimationFrame(() => {
        // Browser Back can restore the previous scroll position after the layout effect.
        restoreSpreadScroll();
        delete stage.dataset.restoring;
      });
    } else {
      snapToScroll();
    }

    // Warm cover image decoding in the background without blocking scroll updates.
    for (const el of stage.querySelectorAll<HTMLElement>(".jewel")) {
      const cover = el.dataset.cover;
      if (!cover) continue;
      const image = new Image();
      image.src = cover;
      void image.decode().catch(() => {});
    }

    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener("resize", snapToScroll, { signal });
    window.addEventListener("pageshow", snapToScroll, { signal });
    motion.addEventListener("change", snapToScroll, { signal });

    return () => {
      controller.abort();
      stopLoop();
      cancelAnimationFrame(restoreFrame);
      cancelAnimations();
      delete stage.dataset.ready;
      delete stage.dataset.restoring;
      delete root.dataset.cdIntro;
    };
  }, [stageRef]);

  return { isSpreadRef, scrollToSpread };
}
