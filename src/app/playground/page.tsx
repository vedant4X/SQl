import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2";
import { BRAND_NAME } from "@/config/brand";
import { SHOW_PLAYGROUND } from "@/config/features";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { PLAYGROUND_DRAFT_KEY } from "@/lib/drafts";
import { getAppPool } from "@/server/db/pools";
import { GUEST_COOKIE_NAME } from "@/server/auth/guest";
import { getSessionCookieName, SESSION_COOKIE_NAME, validateSession } from "@/server/auth/session";
import {
  findActiveSandboxRow,
  getSandboxQuotas,
  type SandboxOwnerType,
} from "@/server/playground/provisioner";
import { measureSandboxUsage } from "@/server/playground/runner";
import { PlaygroundClient, type SandboxClientState } from "@/components/playground/PlaygroundClient";

export const metadata: Metadata = {
  title: `Freeform Playground - ${BRAND_NAME}`,
  ...(SHOW_PLAYGROUND ? {} : { robots: { index: false } }),
  description: "Interactive MySQL 8.4 sandbox playground for freeform schema creation and querying.",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PlaygroundPage() {
  const cookieStore = await cookies();
  const sessionToken =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  let session = null;
  try {
    session = sessionToken ? await validateSession(sessionToken) : null;
  } catch (err) {
    console.error("Playground session validation error:", err);
  }
  const rawGuest = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  const guestId = rawGuest && UUID_RE.test(rawGuest) ? rawGuest : null;

  const ownerType: SandboxOwnerType = session ? "user" : "guest";
  const ownerId = session ? session.userId : guestId;
  const quotas = getSandboxQuotas(ownerType);

  let initialSandbox: SandboxClientState | null = null;
  if (ownerId) {
    try {
      const row = await findActiveSandboxRow(ownerType, ownerId);
      if (row && row.db_user) {
        const usage = await measureSandboxUsage(row.schema_name);
        initialSandbox = {
          id: row.id,
          ownerType,
          tableCount: usage.tableCount,
          maxTables: quotas.maxTables,
          storageBytesUsed: usage.usedBytes,
          maxBytes: quotas.maxBytes,
          tables: usage.tables,
        };
      }
    } catch (err) {
      console.error("Playground sandbox lookup error:", err);
    }
  }

  let initialDraft: string | null = null;
  if (session) {
    try {
      const appPool = getAppPool();
      const [draftRows] = await appPool.query<RowDataPacket[]>(
        "SELECT draft_text FROM user_drafts WHERE user_id = ? AND question_id = ?",
        [session.userId, PLAYGROUND_DRAFT_KEY]
      );
      if (draftRows.length > 0) {
        initialDraft = String(draftRows[0].draft_text);
      }
    } catch (err) {
      console.error("Playground draft lookup error:", err);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <Navbar />

      <main id="main-content" className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-8">
        <PlaygroundClient
          initialSandbox={initialSandbox}
          initialQuotas={{
            maxBytes: quotas.maxBytes,
            maxTables: quotas.maxTables,
          }}
          initialDraft={initialDraft}
          isAuthenticated={Boolean(session)}
        />
      </main>

      <Footer />
    </div>
  );
}
