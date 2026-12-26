"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { pendingReturn } from "./open-disc";

export function useCollectionIntro(stageRef: RefObject<HTMLDivElement | null>) {
  const finish = useRef<(() => void) | null>(null);
  const eligible = useRef(false);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    const root = document.documentElement;
    if (!stage || (!root.hasAttribute("data-cd-intro") && !eligible.current)) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    if (location.hash || pendingReturn() || motion.matches) {
      delete root.dataset.cdIntro;
      return;
    }
    eligible.current = true;
    root.dataset.cdIntro = "";
    const controller = new AbortController();
    const { signal } = controller;
    const cases = Array.from(stage.querySelectorAll<HTMLElement>(".jewel"));
    const animations: Animation[] = [];
    const section = stage.closest("section")!;
    const wrapper = section.parentElement!;
    // Measure the actual spacer. Rounding the two containing boxes independently
    // can leave a pixel of scroll behind on fractional viewport sizes.
    const measureTravel = () => Math.round(parseFloat(getComputedStyle(wrapper, "::after").height));
    let travel = measureTravel();
    let progress = 0;
    let frame = 0;
    let releaseFrame = 0;
    let decoded = false;

    function complete() {
      const corrected = Math.max(0, scrollY - travel);
      stage!.dataset.releasing = "";
      delete root.dataset.cdIntro;
      animations.forEach((animation) => animation.cancel());
      window.scrollTo({ top: corrected, behavior: "instant" });
      eligible.current = false;
      finish.current = null;
      controller.abort();
      cancelAnimationFrame(frame);
      releaseFrame = requestAnimationFrame(() => {
        delete stage!.dataset.releasing;
      });
    }
    finish.current = complete;

    function update() {
      frame = 0;
      progress = Math.max(progress, Math.min(1, scrollY / Math.max(1, travel)));
      if (progress >= 1) return complete();
      if (!progress) return;
      if (!animations.length) {
        root.dataset.cdIntro = "spreading";
        for (const el of cases) {
          const animation = el.animate(
            [{ transform: "var(--stack-pose)" }, { transform: "var(--spread-pose)" }],
            { duration: 1000, easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "both" }
          );
          animation.pause();
          animation.currentTime = 0;
          animations.push(animation);
        }
      }
      animations.forEach((animation, index) => {
        const delay = Math.abs(Number(cases[index].dataset.slot)) * 0.055;
        animation.currentTime = Math.max(0, (progress - delay) / (1 - delay)) * 1000;
      });
    }
    function schedule() {
      if (decoded && !frame) frame = requestAnimationFrame(update);
    }
    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener(
      "resize",
      () => {
        travel = measureTravel();
        schedule();
      },
      { signal }
    );
    window.addEventListener("keydown", complete, { capture: true, signal });
    window.addEventListener("hashchange", complete, { signal });
    window.addEventListener("pagehide", complete, { signal });
    motion.addEventListener("change", complete, { signal });

    // All eleven mounted cases will be exposed by scrolling. Decode their actual
    // sources before advancing any of their transforms, including on a fast fling.
    const covers = cases.map((el) => {
      const image = new Image();
      image.src = el.dataset.cover!;
      return image.decode();
    });
    void Promise.allSettled(covers).then(() => {
      if (signal.aborted) return;
      decoded = true;
      schedule();
    });

    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(releaseFrame);
      animations.forEach((animation) => animation.cancel());
      delete stage.dataset.releasing;
      delete root.dataset.cdIntro;
      finish.current = null;
    };
  }, [stageRef]);

  return finish;
}
