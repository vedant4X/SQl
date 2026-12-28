"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useLayoutEffect } from "react";
import { prepareReturn } from "./open-disc";

export function GalleryBack({ slug }: { slug: string }) {
  useLayoutEffect(() => {
    // The router can unmount this page before browser Back dispatches popstate.
    return () => {
      if (location.pathname === "/") prepareReturn(slug);
    };
  }, [slug]);

  return (
    <Link
      className="mr-6 text-xs font-mono text-text-muted hover:text-accent-ink inline-flex items-center gap-1.5 focus-ring rounded mb-4"
      data-disc-link
      href="/"
      scroll={false}
      onNavigate={() => prepareReturn(slug)}
    >
      <ArrowLeft size={14} /> Back to gallery
    </Link>
  );
}
