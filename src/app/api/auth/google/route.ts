import { z } from "zod";
import { apiError, apiSuccess } from "@/server/api/response";
import { validateCsrf } from "@/server/auth/csrf";
import { beginGoogleFlow, googleFlowCookie } from "@/server/auth/google";
import { getClientIp } from "@/server/auth/ip";
import { googleSignInEnabled } from "@/server/auth/methods";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { getSessionFromRequest } from "@/server/auth/session";
import { env } from "@/server/env";

const input = z.object({ action: z.enum(["sign-in", "link"]) });

export async function POST(req: Request) {
  const noStore = { "Cache-Control": "no-store" };
  if (!googleSignInEnabled()) {
    return apiError("Google sign-in is unavailable.", 503, "GOOGLE_AUTH_UNAVAILABLE", undefined, noStore);
  }

  const csrf = validateCsrf(req);
  if (!csrf.valid || req.headers.get("origin") !== new URL(env.APP_BASE_URL).origin) {
    return apiError("Start Google sign-in from the main site address.", 403, "CSRF_ERROR", undefined, noStore);
  }

  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError("Invalid Google sign-in request.", 400, "VALIDATION_ERROR", undefined, noStore);

  try {
    const rate = await checkRateLimit(`google:ip:${getClientIp(req)}`, 20, 15 * 60);
    if (!rate.allowed) {
      return apiError("Too many sign-in attempts. Please try again later.", 429, "RATE_LIMITED", undefined, {
        ...noStore,
        "Retry-After": String(rate.retryAfter ?? 60),
      });
    }

    const session = parsed.data.action === "link" ? await getSessionFromRequest(req) : null;
    if (parsed.data.action === "link" && !session) {
      return apiError("Sign in to link your Google account.", 401, "UNAUTHORIZED", undefined, noStore);
    }

    const { authorizationUrl, cookieValue } = beginGoogleFlow(session?.id ?? null);
    const response = apiSuccess({ authorizationUrl }, 200, noStore);
    const cookie = googleFlowCookie();
    response.cookies.set(cookie.name, cookieValue, cookie);
    return response;
  } catch {
    console.error("[AUTH:GOOGLE] Could not start sign-in");
    return apiError("Could not start Google sign-in. Please try again.", 500, "INTERNAL_ERROR", undefined, noStore);
  }
}
