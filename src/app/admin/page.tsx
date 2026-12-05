import type { Metadata } from "next";
import Link from "next/link";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { requireAdminPage } from "@/server/auth/admin";
import {
  getAdminOverview,
  lookupAdminPlaygrounds,
  lookupAdminSubmissions,
  lookupAdminUsers,
} from "@/server/admin";
import { AdminConsole } from "@/components/admin/admin-console";

export const metadata: Metadata = {
  title: `Admin Console - ${BRAND_NAME}`,
  description: "Platform metrics, user and submission lookup, and sandbox administration.",
};

export default async function AdminPage() {
  const guard = await requireAdminPage();

  if (!guard.authorized) {
    return (
      <div className="min-h-screen flex flex-col bg-bg text-text">
        <Navbar />
        <main
          id="main-content"
          className="flex-1 max-w-[720px] w-full mx-auto px-4 sm:px-6 py-16 flex items-center justify-center"
        >
          <section
            data-testid="admin-forbidden"
            aria-labelledby="admin-forbidden-heading"
            className="w-full rounded-card bg-surface border border-border p-8 text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-full bg-surface-raised border border-border mx-auto flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-accent-ink" aria-hidden="true" />
            </div>
            <p className="text-xs font-mono uppercase tracking-widest text-accent-ink">
              403 Forbidden
            </p>
            <h1 id="admin-forbidden-heading" className="text-2xl font-bold text-text">
              Admin Privileges Required
            </h1>
            <p className="text-sm text-text-muted max-w-md mx-auto">
              Signed in as <span className="font-mono text-text">{guard.session.user.email}</span>,
              which does not hold the admin role.
            </p>
            <div className="pt-2">
              <Link
                href="/dashboard"
                className="inline-flex items-center px-5 py-2.5 rounded-full bg-accent text-on-accent text-sm font-semibold focus-ring"
              >
                Return to Dashboard
              </Link>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  const [overview, users, submissions, playgrounds] = await Promise.all([
    getAdminOverview(),
    lookupAdminUsers("", 25),
    lookupAdminSubmissions("", "", 25),
    lookupAdminPlaygrounds("", "", 25),
  ]);

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main
        id="main-content"
        className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-border gap-4">
          <div>
            <p className="text-xs font-mono uppercase tracking-widest text-accent-ink mb-2 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Administrator • {guard.session.user.email}</span>
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-text">Admin Console</h1>
            <p className="text-sm text-text-muted mt-1">
              Inspect platform health, look up learners and submissions, and audit playground
              removals.
            </p>
          </div>
          <Link
            href="/dashboard"
            className="px-4 py-2 rounded-full border border-border hover:border-accent text-text hover:text-accent-ink text-xs font-medium transition-colors focus-ring self-start sm:self-auto"
          >
            Back to Dashboard
          </Link>
        </div>

        <AdminConsole
          initialStats={overview.stats}
          initialCleanupPreview={overview.cleanupPreview}
          initialAuditLogs={overview.auditLogs}
          initialUsers={users}
          initialSubmissions={submissions}
          initialPlaygrounds={playgrounds}
        />
      </main>

      <Footer />
    </div>
  );
}
