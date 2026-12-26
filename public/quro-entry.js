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
    location.pathname === "/" &&
    !location.hash &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    root.dataset.cdIntro = "pending";
  }
})();
