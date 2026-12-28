import type { MouseEvent } from "react";

const ease = "cubic-bezier(0.22, 1, 0.36, 1)";
const glide = "cubic-bezier(0.32, 0.72, 0, 1)";

type Visit = { slug: string; slot: number; inspect: boolean };
type Arrival = Visit & { origin: DOMRect };
// Transient navigation state only. A direct topic visit returns to its center slot.
let visit: Visit | undefined;
let arrival: Arrival | undefined;
export function pendingReturn() {
  return arrival;
}

export function prepareReturn(slug: string) {
  const disc = document.querySelector(".topic-disc");
  if (!disc) return;
  arrival = {
    ...(visit?.slug === slug ? visit : { slug, slot: 0, inspect: false }),
    origin: disc.getBoundingClientRect(),
  };
}

export function returnDisc(stage: HTMLElement, trip: Arrival) {
  if (trip !== arrival) return;
  arrival = undefined;
  const source = stage.querySelector<HTMLElement>('[data-slot="' + trip.slot + '"]');
  if (source) fly(source, stage, trip.origin);
}

// Keep a presentation-only copy alive across Next's loading and topic layouts.
// Navigation starts immediately, independently of the animation.
export function openDisc(event: MouseEvent<HTMLAnchorElement>) {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  )
    return;

  const link = event.currentTarget;
  const source = link.matches(".jewel")
    ? link
    : link.closest(".collection")?.querySelector<HTMLElement>('.jewel[data-slot="0"]');
  const stage = source?.parentElement;
  if (!source || !stage) return;
  visit = {
    slug: link.pathname.split("/").pop() ?? "",
    slot: Number(source.dataset.slot),
    inspect: stage.dataset.inspect === "true",
  };
  fly(source, stage);
}

function fly(source: HTMLElement, stage: HTMLElement, headerDisc?: DOMRect) {
  if (
    !Element.prototype.animate ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.querySelector(".disc-flight")
  )
    return;

  const scene = document.createElement("div");
  scene.className = "disc-flight";

  scene.setAttribute("aria-hidden", "true");
  const backdrop = document.createElement("div");
  backdrop.className = "flight-backdrop";
  const pivot = document.createElement("div");
  pivot.className = "flight-pivot";
  const frame = document.createElement("div");
  frame.className = "jewel";
  frame.style.cssText = source.style.cssText;
  for (const child of source.children) frame.append(child.cloneNode(true));
  const lid = frame.querySelector<HTMLElement>(".lid");
  const record = frame.querySelector<HTMLElement>(".record");
  if (!lid || !record) return;

  const bounds = stage.getBoundingClientRect();
  const start = getComputedStyle(source).transform;
  const size = source.offsetWidth;
  scene.style.setProperty("--size", size + "px");
  pivot.style.top = bounds.top + bounds.height / 2 + "px";
  pivot.style.left = bounds.left + bounds.width / 2 + "px";
  pivot.append(frame);
  scene.append(backdrop, pivot);
  if (headerDisc) {
    scene.dataset.reverse = "true";
    source.dataset.inFlight = "true";
  }
  document.body.append(scene);

  const controller = new AbortController();
  const { signal } = controller;
  const close = () => controller.abort();
  window.addEventListener("click", close, { signal, capture: true });
  window.addEventListener("touchstart", close, { signal, passive: true, capture: true });
  // The return waits for each phase before moving the disc or closing the lid.
  // Give those animation callbacks time to run on slow frames before cleaning up.
  const timeout = window.setTimeout(close, headerDisc ? 5000 : 1350);
  signal.addEventListener("abort", () => {
    clearTimeout(timeout);
    scene.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
    delete source.dataset.inFlight;
    scene.remove();
  });
  window.addEventListener("popstate", close, { signal });
  window.addEventListener("pagehide", close, { signal });
  window.addEventListener("resize", close, { signal });
  window.addEventListener("wheel", close, { signal, passive: true });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape") e.preventDefault();
      close();
    },
    { signal, capture: true }
  );

  async function play(caseLid: HTMLElement, disc: HTMLElement) {
    const scale = Math.min(1, innerWidth / (size * 2.4));
    // Keep the swung-open lid within the left edge on narrow screens.
    const inset = Math.max(0, size * scale * 1.42 - innerWidth / 2);
    const center = `translate(-50%, -50%) translateX(${inset}px) scale(${scale})`;
    const diameter = Math.min(size, innerWidth * 0.68);
    const x = innerWidth / 2 + Math.min(innerWidth * 0.14, size * 0.56);
    const y = innerHeight / 2 - diameter * 0.16;
    const pose = (cx: number, cy: number, width: number, angle: number) =>
      `translate3d(${cx}px,${cy}px,0) translate(-50%,-50%) scale(${width / diameter}) rotate(${angle}deg)`;
    const lifted = pose(x, y, diameter, 210);
    const hinge = "translateZ(var(--thickness)) rotateY(";
    const closed = hinge + "0deg)";
    const open = hinge + "-148deg)";
    const moveToScreen = () => {
      disc.style.cssText = `width:${diameter}px;height:${diameter}px;left:0;top:0;`;
      disc.style.setProperty("--cover", frame.style.getPropertyValue("--cover"));
      scene.append(disc);
    };
    if (headerDisc) {
      // Measure the actual hub after fitting the open case to this viewport.
      pivot.style.top = "50%";
      frame.style.transform = center;
      caseLid.style.transform = open;
      const socket = disc.getBoundingClientRect();
      const tray = disc.parentElement!;
      moveToScreen();
      const visible = headerDisc.bottom > 0 && headerDisc.top < innerHeight;
      const from = visible
        ? pose(
            headerDisc.left + headerDisc.width / 2,
            headerDisc.top + headerDisc.height / 2,
            headerDisc.width,
            360
          )
        : pose(innerWidth / 2, 0, diameter * 0.38, 360);
      frame.animate(
        [
          { transform: center + " translateX(-65%) rotate(-6deg)", opacity: 0 },
          { transform: center, opacity: 1 },
        ],
        { delay: 60, duration: 360, easing: ease, fill: "both" }
      );
      const glideIn = disc.animate(
        [
          { transform: from, easing: "cubic-bezier(0.25, 0.1, 0.25, 1)" },
          { transform: lifted, offset: 0.5, easing: ease },
          {
            transform: pose(
              socket.left + socket.width / 2,
              socket.top + socket.height / 2,
              socket.width,
              0
            ),
          },
        ],
        { duration: 460, fill: "both" }
      );
      await glideIn.finished;
      if (signal.aborted) return;
      glideIn.cancel();
      disc.removeAttribute("style");
      tray.append(disc);
      scene.dataset.seated = "true";
      await caseLid.animate([{ transform: open }, { transform: closed }], {
        duration: 290,
        easing: ease,
        fill: "both",
      }).finished;
      if (signal.aborted) return;
      // Browser Back may restore scroll after mount. Aim at the live slot.
      const end = stage.getBoundingClientRect();
      const delta = end.top + end.height / 2 - innerHeight / 2;
      pivot.animate([{ transform: "none" }, { transform: "translateY(" + delta + "px)" }], {
        duration: 300,
        easing: ease,
        fill: "both",
      });
      backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: "ease-out", fill: "both" });
      await frame.animate(
        [{ transform: center }, { transform: getComputedStyle(source).transform }],
        { duration: 300, easing: ease, fill: "both" }
      ).finished;
      return;
    }

    // Schedule the outbound choreography on one timeline. Cold navigation can
    // mount the topic late, so give the disc a header destination immediately.
    const release = 420;
    const landing = 780;
    const duration = 1150;
    const pivotMove = "translateY(" + (innerHeight / 2 - bounds.top - bounds.height / 2) + "px)";
    pivot.style.transform = pivotMove;
    frame.style.transform = center;
    const origin = disc.getBoundingClientRect();
    const seated = disc.cloneNode(true) as HTMLElement;
    disc.replaceWith(seated);
    moveToScreen();
    const startPose = pose(
      origin.left + origin.width / 2,
      origin.top + origin.height / 2,
      origin.width,
      0
    );

    const destination = () => {
      const target = document.querySelector<HTMLElement>(".pressing-header .topic-disc");
      if (target) {
        target.dataset.arrived = "true";
        const rect = target.getBoundingClientRect();
        return pose(rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width, 360);
      }
      const width = innerWidth < 640 ? 72 : Math.min(166, Math.max(100, innerWidth * 0.14));
      const gutter = Math.max(0, (innerWidth - 1200) / 2) + (innerWidth < 640 ? 16 : 24);
      return pose(gutter + width / 2, (innerWidth < 768 ? 140 : 158) + width / 2, width, 360);
    };
    const frames = () => [
      { transform: startPose, opacity: 0, offset: 0 },
      { transform: startPose, opacity: 0, offset: release / duration },
      { transform: startPose, opacity: 1, offset: release / duration },
      { transform: lifted, opacity: 1, offset: landing / duration, easing: glide },
      { transform: destination(), opacity: 1 },
    ];
    backdrop.animate(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.18 },
        { opacity: 1, offset: landing / duration },
        { opacity: 0 },
      ],
      { duration, fill: "both" }
    );
    pivot.animate([{ transform: "none" }, { transform: pivotMove }], {
      duration: 320,
      easing: ease,
      fill: "both",
    });
    frame.animate(
      [
        { transform: start, opacity: 1, easing: ease },
        { transform: center, opacity: 1, offset: 0.34 },
        { transform: center, opacity: 1, offset: 0.62 },
        { transform: center + " translateX(-65%) rotate(-6deg)", opacity: 0 },
      ],
      { duration: 780, fill: "both" }
    );
    caseLid.animate([{ transform: closed }, { transform: open }], {
      delay: 90,
      duration: 360,
      easing: ease,
      fill: "both",
    });
    seated.animate([{ opacity: 1 }, { opacity: 0 }], { delay: release, duration: 1, fill: "both" });
    const flight = disc.animate(frames(), { duration, fill: "both" });
    const handoff = window.setTimeout(() => {
      scene.dataset.landing = "true";
      (flight.effect as KeyframeEffect).setKeyframes(frames());
    }, landing);
    signal.addEventListener("abort", () => clearTimeout(handoff), { once: true });
    await flight.finished;
  }

  void play(lid, record)
    .catch(() => {
      // Cancelling during navigation rejects the current animation's finished promise.
    })
    .finally(close);
}
