import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";

export const metadata: Metadata = {
  title: `Privacy Policy - ${BRAND_NAME}`,
  description: "How Quro collects, handles, and protects user data and sessions.",
};

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[800px] w-full mx-auto px-4 py-12 md:py-16">
        <div className="mb-10 pb-6 border-b border-border">
          <p className="text-xs uppercase tracking-widest text-text-muted mb-2 font-mono">
            LEGAL DOCUMENTATION
          </p>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight text-text">
            Privacy Policy
          </h1>
          <p className="text-sm text-text-muted mt-2">
            Effective Date: November 2026 • Platform Version 1.0
          </p>
        </div>

        <article className="prose prose-invert max-w-none space-y-8 text-base leading-relaxed text-text">
          <section>
            <h2 className="text-xl font-semibold text-text mb-3">1. Information We Collect</h2>
            <p className="text-text-muted mb-2">
              {BRAND_NAME} is an educational platform dedicated to real MySQL 8.4 practice. We collect only
              the minimal data necessary to maintain your account, track curriculum progress, and provide
              deterministic query grading:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-text-muted">
              <li>
                <strong className="text-text">Account data.</strong> We store your email address, display
                name, and optional username. When you use Google sign-in, we store your Google account
                identifier and use the email and display name Google supplies. We keep a bcrypt password
                hash for legacy password accounts until they link Google.
              </li>
              <li>
                <strong className="text-text">Learning & Practice Progress:</strong> Graded SQL submissions,
                idempotency identifiers, execution runtime metrics, hints unlocked, XP awarded, and your
                latest verified solutions.
              </li>
              <li>
                <strong className="text-text">Interactive Sandbox Data:</strong> Isolated scratch playground
                schemas created during interactive query experimentation.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">2. Cookies and Local Storage</h2>
            <p className="text-text-muted mb-2">
              We do not use advertising or third-party behavioral tracking cookies. Our cookies serve
              strictly functional security and state purposes:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-text-muted">
              <li>
                <code className="text-accent-ink bg-surface px-1.5 py-0.5 rounded text-sm">quro_session</code>:
                An HttpOnly, SameSite=Lax, secure session token containing a cryptographically random 32-byte
                identifier used to authenticate requests against stored SHA-256 session hashes.
              </li>
              <li>
                <code className="text-accent-ink bg-surface px-1.5 py-0.5 rounded text-sm">quro_theme</code>:
                Preserves your visual interface preference (<code className="text-xs font-mono">dark</code> or{" "}
                <code className="text-xs font-mono">light</code>) and is evaluated server-side to prevent UI flashes.
              </li>
              <li>A short-lived cookie connects your Google sign-in attempt to the browser that started it.</li>
              <li>
                <code className="text-accent-ink bg-surface px-1.5 py-0.5 rounded text-sm">guest_id</code>:
                A temporary UUID cookie allowing anonymous visitors to run sandbox queries and retain
                playground scratch schemas before account registration.
              </li>
              <li>
                <code className="text-accent-ink bg-surface px-1.5 py-0.5 rounded text-sm">quro_mute</code>:
                Stored locally in browser localStorage to remember your audio preference for the solve chime.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">3. How We Process SQL Queries</h2>
            <p className="text-text-muted">
              When you submit a SQL query for grading, your statement runs against dedicated read-only
              MySQL schemas (<code className="text-xs font-mono">ds_*</code>) under strict single-statement
              read-only transactions with enforced statement timeouts. Practice queries are graded in memory
              against deterministic hidden test variants. We never send student queries or student code
              to third-party AI models or external telemetry services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">4. Data Export and Portability</h2>
            <p className="text-text-muted">
              In accordance with data sovereignty principles, you may export your entire learning record
              at any time from your Profile settings via our automated export utility (
              <code className="text-xs font-mono">GET /api/profile/export</code>). This provides an immutable,
              complete JSON archive of your submissions, solved queries, XP events, and drafts.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-semibold text-text mb-3">5. Account Deletion</h2>
            <p className="text-text-muted">
              You retain total ownership of your account. You can permanently delete your account at any
              time directly from your settings page. Account deletion requires your current password and
              executes an immediate hard delete in the primary database, cascading through foreign keys to
              permanently erase your user record, active sessions, submission history, and saved queries.
            </p>
          </section>

          <div className="pt-8 border-t border-border flex justify-between items-center text-sm">
            <Link href="/" className="text-text-muted hover:text-accent-ink transition-colors focus-ring">
              ← Return to Quro
            </Link>
            <Link href="/terms" className="text-text-muted hover:text-accent-ink transition-colors focus-ring">
              Read Terms of Service →
            </Link>
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
