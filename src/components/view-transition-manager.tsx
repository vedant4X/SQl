"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Progressive-enhancement View Transitions handler for internal Next.js links.
 * Falls back cleanly to standard navigation when unsupported or when reduced motion is enabled.
 */
export function ViewTransitionManager() {
  const router = useRouter();
  const pathname = usePathname();
  const resolverRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (resolverRef.current) {
      resolverRef.current();
      resolverRef.current = null;
    }
  }, [pathname]);

  useEffect(() => {
    const doc = document as Document & {
      startViewTransition?: (cb: () => Promise<void> | void) => { finished: Promise<void> };
    };

    if (typeof doc.startViewTransition !== "function") return;

    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const anchor = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.hasAttribute("data-disc-link")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let targetUrl: URL;
      try {
        targetUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (targetUrl.origin !== window.location.origin) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.hash) return;
      if (targetUrl.pathname === window.location.pathname && targetUrl.search === window.location.search) {
        return;
      }

      e.preventDefault();
      doc.startViewTransition?.(
        () =>
          new Promise<void>((resolve) => {
            resolverRef.current = resolve;
            router.push(`${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`);
            setTimeout(() => {
              if (resolverRef.current === resolve) {
                resolverRef.current = null;
                resolve();
              }
            }, 350);
          })
      );
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [router]);

  return null;
}
