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
 * Calls POST /api/auth/merge-guest if a guest session exists, then cleans up localStorage.
 */
export async function runGuestMerge(): Promise<void> {
  try {
    const res = await fetch("/api/auth/merge-guest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    if (res.ok) {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem("quro_guest_solved");
      }
    }
  } catch (err) {
    console.error("Guest merge call failed:", err);
  }
}
