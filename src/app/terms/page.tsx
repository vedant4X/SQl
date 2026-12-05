import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: `Terms of Service - ${BRAND_NAME}`,
  description: "Acceptable use policies, sandbox rules, and terms for the Quro SQL platform.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[800px] w-full mx-auto px-4 py-12 md:py-16">
        <div className="mb-10 pb-6 border-b border-border">
          <p className="text-xs uppercase tracking-widest text-text-muted mb-2 font-mono">
            LEGAL DOCUMENTATION
          </p>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-text">
            Terms of Service
          </h1>
          <p className="text-sm text-text-muted mt-2">
            Effective Date: November 2026 • Platform Version 1.0
          </p>
        </div>

        <article className="prose prose-invert max-w-none space-y-8 text-base leading-relaxed text-text">
          <section>
            <h2 className="text-xl font-semibold text-text mb-3">1. Agreement to Terms</h2>
            <p className="text-text-muted">
              By accessing or using {BRAND_NAME}, you agree to be bound by these Terms of Service. If you
              do not agree with any part of these terms, you may not access the platform or utilize its
              database execution engines.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">2. Sandbox & Practice Acceptable Use</h2>
            <p className="text-text-muted mb-2">
              {BRAND_NAME} provides real MySQL 8.4 database sandbox environments for authentic learning.
              Users agree to abide by strict computational boundaries:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-text-muted">
              <li>
                <strong className="text-text">Practice Grading Boundary:</strong> Practice questions
                strictly accept single <code className="text-xs font-mono">SELECT</code> or{" "}
                <code className="text-xs font-mono">WITH</code> queries executed inside read-only
                transactions against immutable dataset variants.
              </li>
              <li>
                <strong className="text-text">Playground Sandbox Isolation:</strong> Playground environments
                run inside designated temporary schemas (<code className="text-xs font-mono">play_*</code>).
                Statements that attempt to inspect system catalogs, access administrative tables, invoke
                file system operations (<code className="text-xs font-mono">LOAD DATA</code>,{" "}
                <code className="text-xs font-mono">INTO OUTFILE</code>), or alter user grants are strictly
                prohibited and rejected.
              </li>
              <li>
                <strong className="text-text">Resource Guardrails:</strong> Submissions are subject to
                execution timeouts (<code className="text-xs font-mono">5000ms</code>), maximum output
                limits (<code className="text-xs font-mono">1000 rows</code>), and query length constraints (
                <code className="text-xs font-mono">10,000 characters</code>). Deliberate attempts to
                exhaust server CPU or memory through infinite recursive CTEs or locking tricks result in
                immediate connection termination.
              </li>
              <li>
                <strong className="text-text">Scratch Lifecycles:</strong> Guest and student playground
                schemas are ephemeral resources subject to automated pruning after 24 hours of inactivity.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">3. Account Integrity</h2>
            <p className="text-text-muted">
              You are responsible for maintaining the confidentiality of your login credentials. You agree
              not to share credentials, spoof IP identifiers, or abuse password reset mechanisms. Rate
              limiting is strictly enforced across login, forgot-password, and submission endpoints to
              protect platform availability.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">4. Disclaimer of Warranty</h2>
            <p className="text-text-muted">
              {BRAND_NAME} is provided on an &quot;as is&quot; and &quot;as available&quot; basis for educational and practice
              purposes. While our judging engine is deterministic and rigorously tested against hidden test
              suites, we make no guarantees that execution patterns or query plans will perform identically
              in third-party production database distributions.
            </p>
          </section>

          <div className="pt-8 border-t border-border flex justify-between items-center text-sm">
            <Link href="/" className="text-text-muted hover:text-accent-ink transition-colors focus-ring">
              ← Return to Quro
            </Link>
            <Link href="/privacy" className="text-text-muted hover:text-accent-ink transition-colors focus-ring">
              Read Privacy Policy →
            </Link>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
