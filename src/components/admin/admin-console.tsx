"use client";

import { useState, useEffect, useRef } from "react";
import {
  Activity,
  Database,
  FileCode2,
  History,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type {
  AdminAuditEntry,
  AdminPlaygroundItem,
  AdminStats,
  AdminSubmissionLookupItem,
  AdminUserLookupItem,
} from "@/server/admin";

interface CleanupPreviewCounts {
  sessions: number;
  otps: number;
  rateLimits: number;
  playgrounds: number;
  guestPlaygrounds: number;
  userPlaygrounds: number;
  schemasDropped: number;
  dbUsersDropped: number;
}

interface AdminConsoleProps {
  initialStats: AdminStats;
  initialCleanupPreview: CleanupPreviewCounts;
  initialAuditLogs: AdminAuditEntry[];
  initialUsers: AdminUserLookupItem[];
  initialSubmissions: AdminSubmissionLookupItem[];
  initialPlaygrounds: AdminPlaygroundItem[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatIsoShort(iso: string | null): string {
  if (!iso) return "Never";
  return iso.replace("T", " ").slice(0, 19) + "Z";
}

export function AdminConsole({
  initialStats,
  initialCleanupPreview,
  initialAuditLogs,
  initialUsers,
  initialSubmissions,
  initialPlaygrounds,
}: AdminConsoleProps) {
  const [stats, setStats] = useState<AdminStats>(initialStats);
  const [cleanupPreview, setCleanupPreview] =
    useState<CleanupPreviewCounts>(initialCleanupPreview);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>(initialAuditLogs);

  const [userQuery, setUserQuery] = useState("");
  const [users, setUsers] = useState<AdminUserLookupItem[]>(initialUsers);
  const [loadingUsers, setLoadingUsers] = useState(false);

  const [subQuery, setSubQuery] = useState("");
  const [subVerdict, setSubVerdict] = useState("");
  const [submissions, setSubmissions] =
    useState<AdminSubmissionLookupItem[]>(initialSubmissions);
  const [loadingSubs, setLoadingSubs] = useState(false);

  const [pgQuery, setPgQuery] = useState("");
  const [pgOwnerType, setPgOwnerType] = useState("");
  const [playgrounds, setPlaygrounds] =
    useState<AdminPlaygroundItem[]>(initialPlaygrounds);
  const [loadingPgs, setLoadingPgs] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminPlaygroundItem | null>(null);
  const [confirmSchemaInput, setConfirmSchemaInput] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const confirmInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!deleteTarget) return;
    confirmInputRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !deleting) {
        setDeleteTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [deleteTarget, deleting]);

  async function refreshOverview() {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (json?.ok && json.data) {
      setStats(json.data.stats);
      setCleanupPreview(json.data.cleanupPreview);
      setAuditLogs(json.data.auditLogs);
    }
  }

  async function handleUserSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoadingUsers(true);
    try {
      const qs = new URLSearchParams({ q: userQuery.trim(), limit: "25" });
      const res = await fetch(`/api/admin/users?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setUsers(json.data.users || []);
      }
    } finally {
      setLoadingUsers(false);
    }
  }

  async function handleSubmissionSearch(e: React.FormEvent) {
    e.preventDefault();
    setLoadingSubs(true);
    try {
      const qs = new URLSearchParams({
        q: subQuery.trim(),
        verdict: subVerdict,
        limit: "25",
      });
      const res = await fetch(`/api/admin/submissions?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setSubmissions(json.data.submissions || []);
      }
    } finally {
      setLoadingSubs(false);
    }
  }

  async function handlePlaygroundSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setLoadingPgs(true);
    try {
      const qs = new URLSearchParams({
        q: pgQuery.trim(),
        ownerType: pgOwnerType,
        limit: "25",
      });
      const res = await fetch(`/api/admin/playgrounds?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setPlaygrounds(json.data.playgrounds || []);
      }
    } finally {
      setLoadingPgs(false);
    }
  }

  async function handleConfirmDelete(e: React.FormEvent) {
    e.preventDefault();
    if (!deleteTarget || deleting) return;

    setDeleting(true);
    setDeleteError(null);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/admin/playgrounds/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmSchema: confirmSchemaInput.trim() }),
      });
      const json = await res.json();

      if (!res.ok || !json?.ok) {
        setDeleteError(json?.error?.message || "Failed to delete playground.");
        return;
      }

      setStatusMessage(
        `Deleted playground ${json.data.schemaName} (audit ${json.data.auditId.slice(0, 8)}).`
      );
      setDeleteTarget(null);
      setConfirmSchemaInput("");
      await Promise.all([refreshOverview(), handlePlaygroundSearch()]);
    } catch {
      setDeleteError("Network error while deleting playground.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      {statusMessage && (
        <div
          role="status"
          data-testid="admin-status-banner"
          className="rounded-xl border border-accent bg-surface-raised px-4 py-3 text-sm text-text flex items-center justify-between gap-3"
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss notification"
            className="text-text-muted hover:text-text focus-ring rounded p-1"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Platform Stats */}
      <section aria-labelledby="admin-stats-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="admin-stats-heading" className="text-lg font-bold text-text flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            <span>Platform Overview</span>
          </h2>
          <span className="text-xs font-mono text-text-muted">
            Cleanup Pending: {cleanupPreview.sessions} sessions · {cleanupPreview.otps} OTPs ·{" "}
            {cleanupPreview.rateLimits} rate limits · {cleanupPreview.playgrounds} playgrounds
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div data-testid="admin-stat-users" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Total Users</span>
              <Users className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{stats.totalUsers}</div>
            <p className="text-xs text-text-muted mt-1">{stats.adminUsers} admin accounts</p>
          </div>

          <div data-testid="admin-stat-sessions" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Active Sessions</span>
              <Activity className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{stats.activeSessions}</div>
            <p className="text-xs text-text-muted mt-1">Unrevoked & unexpired</p>
          </div>

          <div data-testid="admin-stat-submissions" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Submissions</span>
              <FileCode2 className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{stats.totalSubmissions}</div>
            <p className="text-xs text-text-muted mt-1">{stats.correctSubmissions} correct</p>
          </div>

          <div data-testid="admin-stat-playgrounds" className="rounded-card bg-surface border border-border p-5">
            <div className="flex items-center justify-between text-text-muted mb-2">
              <span className="text-xs uppercase font-mono tracking-wider">Playgrounds</span>
              <Database className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            </div>
            <div className="text-3xl font-bold font-mono text-text">{stats.activePlaygrounds}</div>
            <p className="text-xs text-text-muted mt-1">
              {stats.userPlaygrounds} user · {stats.guestPlaygrounds} guest (
              {formatBytes(stats.totalPlaygroundBytes)})
            </p>
          </div>
        </div>
      </section>

      {/* User Lookup */}
      <section
        aria-labelledby="admin-users-heading"
        data-testid="admin-users-section"
        className="rounded-card bg-surface border border-border p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
          <h2 id="admin-users-heading" className="text-lg font-bold text-text flex items-center gap-2">
            <Users className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            <span>User Lookup</span>
          </h2>
          <form onSubmit={handleUserSearch} className="flex items-center gap-2">
            <label htmlFor="admin-user-search" className="sr-only">
              Search users by email, username, display name, or ID
            </label>
            <input
              id="admin-user-search"
              data-testid="admin-user-search-input"
              type="text"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Email, username, name, or ID"
              className="px-3 py-1.5 rounded-lg bg-bg border border-border text-sm text-text placeholder:text-text-muted focus-ring min-w-[220px]"
            />
            <button
              type="submit"
              data-testid="admin-user-search-btn"
              disabled={loadingUsers}
              className="px-4 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-semibold inline-flex items-center gap-1.5 focus-ring disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingUsers ? "Searching..." : "Search"}</span>
            </button>
          </form>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="User lookup results"
          className="overflow-x-auto focus-ring rounded-lg"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-text-muted font-mono uppercase">
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Solved / Subs</th>
                <th className="py-2 pr-4">XP</th>
                <th className="py-2">Last Login</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-text-muted">
                    No matching users found.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} data-testid={`admin-user-row-${u.email}`}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-text">{u.displayName}</div>
                      <div className="text-text-muted font-mono">{u.email}</div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded-full border border-border font-mono uppercase text-[11px]">
                        {u.role}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text">
                      {u.solvedCount} / {u.submissionCount}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text">{u.xpTotal}</td>
                    <td className="py-2.5 font-mono text-text-muted">
                      {formatIsoShort(u.lastLoginAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Submission Lookup */}
      <section
        aria-labelledby="admin-submissions-heading"
        data-testid="admin-submissions-section"
        className="rounded-card bg-surface border border-border p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-border">
          <h2 id="admin-submissions-heading" className="text-lg font-bold text-text flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            <span>Submission Lookup</span>
          </h2>
          <form onSubmit={handleSubmissionSearch} className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-sub-search" className="sr-only">
              Search submissions by user email or question slug
            </label>
            <input
              id="admin-sub-search"
              data-testid="admin-sub-search-input"
              type="text"
              value={subQuery}
              onChange={(e) => setSubQuery(e.target.value)}
              placeholder="User email or question slug"
              className="px-3 py-1.5 rounded-lg bg-bg border border-border text-sm text-text placeholder:text-text-muted focus-ring min-w-[200px]"
            />
            <label htmlFor="admin-sub-verdict" className="sr-only">
              Filter by verdict
            </label>
            <select
              id="admin-sub-verdict"
              data-testid="admin-sub-verdict-select"
              value={subVerdict}
              onChange={(e) => setSubVerdict(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-bg border border-border text-sm text-text focus-ring"
            >
              <option value="">All Verdicts</option>
              <option value="correct">correct</option>
              <option value="incorrect">incorrect</option>
              <option value="error">error</option>
              <option value="timeout">timeout</option>
            </select>
            <button
              type="submit"
              data-testid="admin-sub-search-btn"
              disabled={loadingSubs}
              className="px-4 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-semibold inline-flex items-center gap-1.5 focus-ring disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingSubs ? "Searching..." : "Search"}</span>
            </button>
          </form>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Submission lookup results"
          className="overflow-x-auto focus-ring rounded-lg"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-text-muted font-mono uppercase">
                <th className="py-2 pr-4">User</th>
                <th className="py-2 pr-4">Question</th>
                <th className="py-2 pr-4">Verdict</th>
                <th className="py-2 pr-4">Runtime</th>
                <th className="py-2">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-text-muted">
                    No matching submissions found.
                  </td>
                </tr>
              ) : (
                submissions.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-4">
                      <div className="font-medium text-text">{s.userDisplayName}</div>
                      <div className="text-text-muted font-mono">{s.userEmail}</div>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text">{s.questionId}</td>
                    <td className="py-2.5 pr-4 font-mono">
                      <span className="px-2 py-0.5 rounded-full border border-border">
                        {s.verdict} ({s.passed}/{s.total})
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text-muted">{s.runtimeMs} ms</td>
                    <td className="py-2.5 font-mono text-text-muted">
                      {formatIsoShort(s.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Playgrounds & Deletion */}
      <section
        aria-labelledby="admin-playgrounds-heading"
        data-testid="admin-playgrounds-section"
        className="rounded-card bg-surface border border-border p-6 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-border">
          <h2 id="admin-playgrounds-heading" className="text-lg font-bold text-text flex items-center gap-2">
            <Database className="w-4 h-4 text-accent-ink" aria-hidden="true" />
            <span>Playground Sandboxes</span>
          </h2>
          <form onSubmit={handlePlaygroundSearch} className="flex flex-wrap items-center gap-2">
            <label htmlFor="admin-pg-search" className="sr-only">
              Search playgrounds by schema, DB user, owner ID, or email
            </label>
            <input
              id="admin-pg-search"
              data-testid="admin-pg-search-input"
              type="text"
              value={pgQuery}
              onChange={(e) => setPgQuery(e.target.value)}
              placeholder="Schema, DB user, or email"
              className="px-3 py-1.5 rounded-lg bg-bg border border-border text-sm text-text placeholder:text-text-muted focus-ring min-w-[200px]"
            />
            <label htmlFor="admin-pg-owner-filter" className="sr-only">
              Filter by owner type
            </label>
            <select
              id="admin-pg-owner-filter"
              value={pgOwnerType}
              onChange={(e) => setPgOwnerType(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-bg border border-border text-sm text-text focus-ring"
            >
              <option value="">All Owners</option>
              <option value="user">user</option>
              <option value="guest">guest</option>
            </select>
            <button
              type="submit"
              disabled={loadingPgs}
              className="px-4 py-1.5 rounded-lg bg-accent text-on-accent text-xs font-semibold inline-flex items-center gap-1.5 focus-ring disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{loadingPgs ? "Loading..." : "Filter"}</span>
            </button>
          </form>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Playground sandboxes table"
          className="overflow-x-auto focus-ring rounded-lg"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-text-muted font-mono uppercase">
                <th className="py-2 pr-4">Schema / DB User</th>
                <th className="py-2 pr-4">Owner</th>
                <th className="py-2 pr-4">Usage</th>
                <th className="py-2 pr-4">Last Used</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {playgrounds.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-text-muted">
                    No active playgrounds match this filter.
                  </td>
                </tr>
              ) : (
                playgrounds.map((pg) => (
                  <tr key={pg.id} data-testid={`admin-pg-row-${pg.schemaName}`}>
                    <td className="py-2.5 pr-4 font-mono">
                      <div className="text-text font-medium">{pg.schemaName}</div>
                      <div className="text-text-muted">{pg.dbUser || "pending user"}</div>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span className="px-2 py-0.5 rounded-full border border-border font-mono uppercase text-[11px] mr-2">
                        {pg.ownerType}
                      </span>
                      <span className="text-text-muted font-mono">
                        {pg.ownerEmail || pg.ownerId.slice(0, 12)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text">
                      {pg.tableCount} tables · {formatBytes(pg.storageBytesUsed)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text-muted">
                      {formatIsoShort(pg.lastUsedAt)}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        data-testid={"admin-pg-delete-" + pg.schemaName}
                        onClick={() => {
                          setDeleteTarget(pg);
                          setConfirmSchemaInput("");
                          setDeleteError(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:border-accent text-text hover:text-accent-ink font-medium focus-ring"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Audit Log */}
      <section
        aria-labelledby="admin-audit-heading"
        data-testid="admin-audit-section"
        className="rounded-card bg-surface border border-border p-6 space-y-4"
      >
        <div className="pb-4 border-b border-border flex items-center gap-2">
          <History className="w-4 h-4 text-accent-ink" aria-hidden="true" />
          <h2 id="admin-audit-heading" className="text-lg font-bold text-text">
            Recent Admin Audit Log
          </h2>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-label="Admin audit log table"
          className="overflow-x-auto focus-ring rounded-lg"
        >
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-border text-text-muted font-mono uppercase">
                <th className="py-2 pr-4">Timestamp</th>
                <th className="py-2 pr-4">Admin</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Target</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {auditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-text-muted">
                    No admin audit actions recorded yet.
                  </td>
                </tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} data-testid={`admin-audit-row-${log.targetId}`}>
                    <td className="py-2.5 pr-4 font-mono text-text-muted">
                      {formatIsoShort(log.createdAt)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-text">
                      {log.adminEmail || log.adminUserId}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-accent-ink">{log.action}</td>
                    <td className="py-2.5 pr-4 font-mono text-text">
                      {log.targetType}: {log.targetId.slice(0, 12)}
                    </td>
                    <td className="py-2.5 font-mono text-text-muted">
                      {JSON.stringify(log.details)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Typed Confirmation Modal for Playground Deletion */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-pg-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleConfirmDelete}
            className="w-full max-w-md rounded-card bg-surface border border-border p-6 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="delete-pg-title" className="text-lg font-bold text-text">
                  Confirm Playground Deletion
                </h3>
                <p className="text-xs text-text-muted mt-1">
                  This permanently drops MySQL schema{" "}
                  <code className="font-mono text-text">{deleteTarget.schemaName}</code> and its
                  sandbox user, and logs an audit entry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                aria-label="Close confirmation dialog"
                className="p-1.5 rounded-lg border border-border text-text-muted hover:text-text focus-ring"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label
                htmlFor="confirm-schema-input"
                className="block text-xs font-mono text-text-muted mb-1.5"
              >
                Type <span className="text-text font-semibold">{deleteTarget.schemaName}</span> to
                confirm
              </label>
              <input
                ref={confirmInputRef}
                id="confirm-schema-input"
                data-testid="admin-confirm-schema-input"
                type="text"
                value={confirmSchemaInput}
                onChange={(e) => setConfirmSchemaInput(e.target.value)}
                placeholder={deleteTarget.schemaName}
                className="w-full px-3 py-2 rounded-lg bg-bg border border-border text-sm font-mono text-text focus-ring"
              />
            </div>

            {deleteError && (
              <p role="alert" className="text-xs text-accent-ink font-medium">
                {deleteError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-border text-xs font-medium text-text hover:border-accent focus-ring disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="admin-confirm-delete-btn"
                disabled={
                  deleting || confirmSchemaInput.trim() !== deleteTarget.schemaName
                }
                className="px-4 py-2 rounded-lg bg-accent text-on-accent text-xs font-semibold focus-ring disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete Playground"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
