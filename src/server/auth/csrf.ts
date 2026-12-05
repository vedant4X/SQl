import { env } from "@/server/env";

export interface CsrfValidationResult {
  valid: boolean;
  status?: number;
  error?: string;
}

/**
 * Validates CSRF requirements according to Section 6:
 * Every POST, PATCH, and DELETE requires Content-Type: application/json
 * and an Origin header that matches APP_BASE_URL. Otherwise return 403.
 */
export function validateCsrf(req: Request): CsrfValidationResult {
  const method = req.method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) {
    return { valid: true };
  }

  // 1. Content-Type check
  const contentType = req.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      valid: false,
      status: 403,
      error: "Content-Type must be application/json",
    };
  }

  // 2. Origin check
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  const normalizedBaseUrl = env.APP_BASE_URL.replace(/\/+$/, "").toLowerCase();
  const allowedOrigins = new Set([normalizedBaseUrl]);

  // Allow exact Vercel Preview deployment & branch origins when running in Vercel preview
  if (process.env.VERCEL === "1" && process.env.VERCEL_ENV === "preview") {
    if (process.env.VERCEL_URL) {
      allowedOrigins.add(`https://${process.env.VERCEL_URL.toLowerCase()}`);
    }
    if (process.env.VERCEL_BRANCH_URL) {
      allowedOrigins.add(`https://${process.env.VERCEL_BRANCH_URL.toLowerCase()}`);
    }
  }

  if (env.NODE_ENV !== "production" && host) {
    allowedOrigins.add(`http://${host}`.toLowerCase());
    allowedOrigins.add(`https://${host}`.toLowerCase());
  }

  if (origin) {
    const normalizedOrigin = origin.replace(/\/+$/, "").toLowerCase();
    if (!allowedOrigins.has(normalizedOrigin)) {
      return {
        valid: false,
        status: 403,
        error: "Invalid Origin header",
      };
    }
    return { valid: true };
  }

  // If Origin header is absent (e.g. some same-origin proxy setups), check Referer
  const referer = req.headers.get("referer");
  if (referer) {
    try {
      const refererUrl = new URL(referer);
      const refererOrigin = refererUrl.origin.toLowerCase();
      if (!allowedOrigins.has(refererOrigin)) {
        return {
          valid: false,
          status: 403,
          error: "Invalid Referer origin",
        };
      }
      return { valid: true };
    } catch {
      return {
        valid: false,
        status: 403,
        error: "Malformed Referer header",
      };
    }
  }

  // Both Origin and Referer missing on mutating request
  return {
    valid: false,
    status: 403,
    error: "Missing Origin or Referer header",
  };
}
