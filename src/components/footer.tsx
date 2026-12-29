import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { SHOW_PLAYGROUND } from "@/config/features";

export function Footer() {
  return (
    <footer className="border-t border-border bg-bg py-12 px-4 sm:px-6">
      <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
          <BrandLogo size="md" />
          <span className="hidden sm:inline text-border">•</span>
          <p className="text-sm text-text-muted">
            The strict MySQL 8.4 practice platform with deterministic hidden grading.
          </p>
        </div>

        <nav aria-label="Footer Links" className="flex flex-wrap items-center justify-center gap-6 text-sm text-text-muted">
          <Link href="/curriculum" className="hover:text-text transition-colors focus-ring">
            Curriculum
          </Link>
          <Link href="/interview" className="hover:text-text transition-colors focus-ring">
            Interview
          </Link>
          <Link href="/notes" className="hover:text-text transition-colors focus-ring">
            Notes
          </Link>
          {SHOW_PLAYGROUND && (
            <Link href="/playground" className="hover:text-text transition-colors focus-ring">
              Playground
            </Link>
          )}
          <Link href="/dashboard" className="hover:text-text transition-colors focus-ring">
            Dashboard
          </Link>
          <Link href="/privacy" className="hover:text-text transition-colors focus-ring">
            Privacy Policy
          </Link>
          <Link href="/terms" className="hover:text-text transition-colors focus-ring">
            Terms of Service
          </Link>
        </nav>
      </div>
    </footer>
  );
}
