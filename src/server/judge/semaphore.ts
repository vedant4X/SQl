/**
 * Bounded per-key and global concurrency limiter for SQL execution routes (/run, /submit).
 * Prevents a single user/guest or burst from saturating serverless MySQL connections.
 */
const activeByKey = new Map<string, number>();
let activeGlobal = 0;

export const MAX_CONCURRENT_PER_OWNER = 5;
export const MAX_CONCURRENT_GLOBAL = 16;

export interface ConcurrencyLease {
  release: () => void;
}

export function acquireExecutionSlot(
  ownerKey: string,
  perOwnerLimit = MAX_CONCURRENT_PER_OWNER,
  globalLimit = MAX_CONCURRENT_GLOBAL
): ConcurrencyLease | null {
  const currentOwner = activeByKey.get(ownerKey) ?? 0;
  if (currentOwner >= perOwnerLimit || activeGlobal >= globalLimit) {
    return null;
  }

  activeByKey.set(ownerKey, currentOwner + 1);
  activeGlobal += 1;

  let released = false;
  return {
    release: () => {
      if (released) return;
      released = true;
      activeGlobal = Math.max(0, activeGlobal - 1);
      const next = (activeByKey.get(ownerKey) ?? 1) - 1;
      if (next <= 0) {
        activeByKey.delete(ownerKey);
      } else {
        activeByKey.set(ownerKey, next);
      }
    },
  };
}
