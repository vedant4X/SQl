import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { getAppPool } from "@/server/db";
import { env } from "@/server/env";
import { cleanupExpiredSandboxes } from "@/server/playground/provisioner";

export interface CleanupOptions {
  dryRun?: boolean;
  batchSize?: number;
  maxBatches?: number;
}

export interface CleanupSummary {
  dryRun: boolean;
  batchSize: number;
  maxBatches: number;
  counts: {
    sessions: number;
    otps: number;
    rateLimits: number;
    playgrounds: number;
    guestPlaygrounds: number;
    userPlaygrounds: number;
    schemasDropped: number;
    dbUsersDropped: number;
  };
  hasMore: {
    sessions: boolean;
    otps: boolean;
    rateLimits: boolean;
    playgrounds: boolean;
  };
}

/**
 * Verifies Authorization: Bearer <CRON_SECRET> using fixed-length HMAC digests
 * and crypto.timingSafeEqual so header length cannot leak timing side-channels.
 */
export function isAuthorizedCronRequest(req: Request): boolean {
  const secret = env.CRON_SECRET;
  if (!secret) return false;

  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return false;

  const providedToken = authHeader.slice("Bearer ".length);
  const key = Buffer.from(secret, "utf8");
  const expectedDigest = crypto.createHmac("sha256", key).update(secret, "utf8").digest();
  const providedDigest = crypto.createHmac("sha256", key).update(providedToken, "utf8").digest();

  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

const CLEANUP_SQL = {
  sessions: {
    count:
      "SELECT COUNT(*) AS cnt FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3) OR (revoked_at IS NOT NULL AND revoked_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)",
    deleteBatch:
      "DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3) OR (revoked_at IS NOT NULL AND revoked_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY) ORDER BY expires_at ASC LIMIT ?",
    hasRemaining:
      "SELECT 1 FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3) OR (revoked_at IS NOT NULL AND revoked_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY) LIMIT 1",
  },
  email_otps: {
    count:
      "SELECT COUNT(*) AS cnt FROM email_otps WHERE expires_at <= UTC_TIMESTAMP(3) OR (consumed_at IS NOT NULL AND consumed_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)",
    deleteBatch:
      "DELETE FROM email_otps WHERE expires_at <= UTC_TIMESTAMP(3) OR (consumed_at IS NOT NULL AND consumed_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY) ORDER BY expires_at ASC LIMIT ?",
    hasRemaining:
      "SELECT 1 FROM email_otps WHERE expires_at <= UTC_TIMESTAMP(3) OR (consumed_at IS NOT NULL AND consumed_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY) LIMIT 1",
  },
  rate_limits: {
    count:
      "SELECT COUNT(*) AS cnt FROM rate_limits WHERE window_start < UTC_TIMESTAMP(3) - INTERVAL 24 HOUR",
    deleteBatch:
      "DELETE FROM rate_limits WHERE window_start < UTC_TIMESTAMP(3) - INTERVAL 24 HOUR ORDER BY window_start ASC LIMIT ?",
    hasRemaining:
      "SELECT 1 FROM rate_limits WHERE window_start < UTC_TIMESTAMP(3) - INTERVAL 24 HOUR LIMIT 1",
  },
} as const;

async function runBatchedDelete(
  table: keyof typeof CLEANUP_SQL,
  dryRun: boolean,
  batchSize: number,
  maxBatches: number
): Promise<{ count: number; hasMore: boolean }> {
  const appPool = getAppPool();
  const maxItems = batchSize * maxBatches;
  const queries = CLEANUP_SQL[table];

  if (dryRun) {
    const [rows] = await appPool.query<RowDataPacket[]>(queries.count);
    const totalEligible = Number(rows[0]?.cnt || 0);
    return {
      count: Math.min(totalEligible, maxItems),
      hasMore: totalEligible > maxItems,
    };
  }

  let deleted = 0;
  let hasMore = false;

  for (let batch = 0; batch < maxBatches; batch++) {
    const [res] = await appPool.query<ResultSetHeader>(queries.deleteBatch, [batchSize]);
    deleted += res.affectedRows;

    if (res.affectedRows < batchSize) {
      hasMore = false;
      break;
    }

    if (batch === maxBatches - 1) {
      const [rem] = await appPool.query<RowDataPacket[]>(queries.hasRemaining);
      hasMore = rem.length > 0;
    }
  }

  return { count: deleted, hasMore };
}

/**
 * Parses cron cleanup query options (?dryRun=true&batchSize=100&maxBatches=10).
 */
export function parseCleanupQueryParams(url: string): CleanupOptions {
  const { searchParams } = new URL(url);
  const dryRunRaw = searchParams.get("dryRun");
  const dryRun = dryRunRaw === "true" || dryRunRaw === "1";

  const rawBatch = Number(searchParams.get("batchSize"));
  const batchSize =
    Number.isInteger(rawBatch) && rawBatch >= 1 ? Math.min(rawBatch, 500) : 100;

  const rawMaxBatches = Number(searchParams.get("maxBatches"));
  const maxBatches =
    Number.isInteger(rawMaxBatches) && rawMaxBatches >= 1
      ? Math.min(rawMaxBatches, 100)
      : 10;

  return { dryRun, batchSize, maxBatches };
}

/**
 * Executes periodic security and hygiene cleanup:
 * - Expired sessions (or revoked > 7 days)
 * - Expired OTPs (or consumed > 7 days)
 * - Stale rate limit windows (> 24 hours)
 * - Guest playgrounds inactive >= 7 days & user playgrounds inactive >= 30 days
 *   (dropping only recorded `play_*` schemas and their `qp_*` DB users)
 */
export async function runAllCleanups(
  options: CleanupOptions = {}
): Promise<CleanupSummary> {
  const dryRun = Boolean(options.dryRun);
  const batchSize = Math.min(Math.max(Math.trunc(options.batchSize ?? 100), 1), 500);
  const maxBatches = Math.min(Math.max(Math.trunc(options.maxBatches ?? 10), 1), 100);

  const sessions = await runBatchedDelete("sessions", dryRun, batchSize, maxBatches);
  const otps = await runBatchedDelete("email_otps", dryRun, batchSize, maxBatches);
  const rateLimits = await runBatchedDelete("rate_limits", dryRun, batchSize, maxBatches);

  const playgrounds = await cleanupExpiredSandboxes({
    dryRun,
    batchSize,
    maxBatches,
  });

  return {
    dryRun,
    batchSize,
    maxBatches,
    counts: {
      sessions: sessions.count,
      otps: otps.count,
      rateLimits: rateLimits.count,
      playgrounds: playgrounds.expiredRemoved,
      guestPlaygrounds: playgrounds.guestRemoved,
      userPlaygrounds: playgrounds.userRemoved,
      schemasDropped: playgrounds.schemasDropped,
      dbUsersDropped: playgrounds.dbUsersDropped,
    },
    hasMore: {
      sessions: sessions.hasMore,
      otps: otps.hasMore,
      rateLimits: rateLimits.hasMore,
      playgrounds: playgrounds.hasMore,
    },
  };
}
