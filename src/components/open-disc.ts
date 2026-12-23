import type { MouseEvent } from "react";

const ease = "cubic-bezier(.22,.75,.19,1)";
const glide = "cubic-bezier(.45,0,.2,1)";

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
  scene.addEventListener("click", close, { signal });
  const timeout = window.setTimeout(close, 5500);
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
      if (e.key === "Escape" || e.key === "Tab") close();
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
          { transform: center + " translateX(-85%) rotate(-9deg)", opacity: 0 },
          { transform: center, opacity: 1 },
        ],
        { delay: 260, duration: 650, easing: glide, fill: "both" }
      );
      const glideIn = disc.animate(
        [
          { transform: from, easing: "cubic-bezier(.3,0,.6,.65)" },
          { transform: lifted, offset: 0.48, easing: "cubic-bezier(.36,.46,.5,1)" },
          {
            transform: pose(
              socket.left + socket.width / 2,
              socket.top + socket.height / 2,
              socket.width,
              0
            ),
          },
        ],
        { duration: 1040, fill: "both" }
      );
      await glideIn.finished;
      if (signal.aborted) return;
      glideIn.cancel();
      disc.removeAttribute("style");
      tray.append(disc);
      scene.dataset.seated = "true";
      await caseLid.animate([{ transform: open }, { transform: closed }], {
        duration: 510,
        easing: glide,
        fill: "both",
      }).finished;
      if (signal.aborted) return;
      // Browser Back may restore scroll after mount. Aim at the live slot.
      const end = stage.getBoundingClientRect();
      const delta = end.top + end.height / 2 - innerHeight / 2;
      pivot.animate([{ transform: "none" }, { transform: "translateY(" + delta + "px)" }], {
        duration: 510,
        easing: glide,
        fill: "both",
      });
      backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, fill: "both" });
      await frame.animate(
        [{ transform: center }, { transform: getComputedStyle(source).transform }],
        { duration: 510, easing: glide, fill: "both" }
      ).finished;
      return;
    }

    backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 270, fill: "both" });
    pivot.animate(
      [
        { transform: "none" },
        { transform: "translateY(" + (innerHeight / 2 - bounds.top - bounds.height / 2) + "px)" },
      ],
      { duration: 410, easing: ease, fill: "both" }
    );
    frame.animate([{ transform: start }, { transform: center }], {
      duration: 410,
      easing: ease,
      fill: "both",
    });

    await caseLid.animate([{ transform: closed }, { transform: open }], {
      duration: 600,
      delay: 180,
      easing: glide,
      fill: "both",
    }).finished;
    if (signal.aborted) return;

    // The lid has cleared the spindle. Continue in viewport coordinates so
    // the disc can leave the case and land exactly over the destination art.
    const origin = disc.getBoundingClientRect();

    moveToScreen();
    frame.animate(
      [
        { transform: center, opacity: 1 },
        { transform: center + " translateX(-85%) rotate(-9deg)", opacity: 0 },
      ],
      { duration: 620, easing: glide, fill: "both" }
    );
    await disc.animate(
      [
        {
          transform: pose(
            origin.left + origin.width / 2,
            origin.top + origin.height / 2,
            origin.width,
            0
          ),
        },
        { transform: lifted },
      ],
      { duration: 590, easing: "cubic-bezier(.33,0,.63,.62)", fill: "both" }
    ).finished;
    if (signal.aborted) return;
    const spin = disc.animate([{ transform: lifted }, { transform: pose(x, y, diameter, 570) }], {
      duration: 800,
      iterations: Infinity,
    });
    let target = document.querySelector<HTMLElement>(".pressing-header .topic-disc");
    while (!target && !signal.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      target = document.querySelector<HTMLElement>(".pressing-header .topic-disc");
    }
    if (!target || signal.aborted) return;
    target.dataset.arrived = "true";
    const dest = target.getBoundingClientRect();
    const angle = 210 + (Number(spin.currentTime) * 360) / 800;
    spin.cancel();
    scene.dataset.landing = "true";
    backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 440, fill: "both" });
    await disc.animate(
      [
        { transform: pose(x, y, diameter, angle) },
        {
          transform: pose(
            dest.left + dest.width / 2,
            dest.top + dest.height / 2,
            dest.width,
            Math.ceil((angle + 100) / 360) * 360
          ),
        },
      ],
      { duration: 640, easing: "cubic-bezier(.32,.68,.32,1)", fill: "both" }
    ).finished;
  }

  void play(lid, record)
    .catch(() => {
      // Cancelling during navigation rejects the current animation's finished promise.
    })
    .finally(close);
}
