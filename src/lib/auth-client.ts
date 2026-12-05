import {
  clearMergedLocalDrafts,
  collectLocalDraftsForMerge,
} from "@/lib/drafts";

export interface AuthResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
}

/**
 * Calls POST /api/auth/merge-guest with guest sandbox & localStorage drafts
 * (both question drafts and playground drafts), then clears local guest storage.
 */
export async function runGuestMerge(): Promise<void> {
  try {
    const drafts = collectLocalDraftsForMerge();
    const res = await fetch("/api/auth/merge-guest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ drafts }),
    });
    if (res.ok) {
      clearMergedLocalDrafts();
    }
  } catch (err) {
    console.error("Guest merge call failed:", err);
  }
}
