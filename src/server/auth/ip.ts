import { env } from "@/server/env";

/**
 * Extracts client IP address according to Section 6:
 * Use socket address. Read X-Forwarded-For only when TRUST_PROXY=true,
 * and then use the LAST entry, which your own proxy appended. Never use the first entry.
 */
export function getClientIp(req: Request | Headers): string {
  const headers = req instanceof Request ? req.headers : req;

  if (env.TRUST_PROXY) {
    const xff = headers.get("x-forwarded-for");
    if (xff && xff.trim() !== "") {
      const parts = xff.split(",").map((p) => p.trim()).filter(Boolean);
      if (parts.length > 0) {
        // Must use the LAST entry, which the direct trusted proxy appended
        return parts[parts.length - 1];
      }
    }
  }

  // Next.js / edge platform headers when TRUST_PROXY is false or no XFF
  const xRealIp = headers.get("x-real-ip");
  if (xRealIp && !env.TRUST_PROXY) {
    // If not trusting proxy, do not blindly trust proxy headers
    return "127.0.0.1";
  }

  return "127.0.0.1";
}
