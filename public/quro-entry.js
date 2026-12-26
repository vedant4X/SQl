// A classic head script runs before the static gallery or theme can paint.
(() => {
  const root = document.documentElement;
  const theme = document.cookie.match(/(?:^|; )quro_theme=(light|dark|system)(?:;|$)/)?.[1];
  root.dataset.theme =
    theme === "system"
      ? matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : theme || "dark";

  if (
    location.pathname !== "/" ||
    location.hash ||
    scrollY ||
    ["back_forward", "reload"].includes(performance.getEntriesByType("navigation")[0]?.type) ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return;
  try {
    if (sessionStorage.getItem("quro.gallery.entered")) return;
    sessionStorage.setItem("quro.gallery.entered", "1");
    root.dataset.cdIntro = "pending";
    // Keyboard navigation must also work between first paint and hydration.
    window.addEventListener(
      "keydown",
      () => {
        if (root.dataset.cdIntro === "pending") delete root.dataset.cdIntro;
      },
      { capture: true, once: true }
    );
  } catch {
    // Storage can be disabled. Leave the ordinary gallery fully usable.
  }
})();
