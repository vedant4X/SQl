import { NextRequest, NextResponse } from "next/server";
import {
  getGoogleIdentity,
  googleCompletionCookie,
  googleFlowCookie,
  readGoogleFlow,
  sealMobileAuthCode,
} from "@/server/auth/google";
import { findOrCreateGoogleUser, linkGoogleUser } from "@/server/auth/google-users";
import { googleSignInEnabled } from "@/server/auth/methods";
import { createSession, getSessionCookieOptions, getSessionFromRequest } from "@/server/auth/session";
import { getAppPool } from "@/server/db/pools";
import { env } from "@/server/env";

function redirectTo(path: string, clearFlow = true) {
  const target = path.startsWith("quro://") ? path : new URL(path, env.APP_BASE_URL);
  const response = NextResponse.redirect(target, {
    status: 303,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  if (clearFlow) {
    const cookie = googleFlowCookie(0);
    response.cookies.set(cookie.name, "", cookie);
  }
  return response;
}

export async function GET(req: NextRequest) {
  if (!googleSignInEnabled()) return redirectTo("/login", false);

  const params = req.nextUrl.searchParams;
  const cookie = req.cookies.get(googleFlowCookie().name)?.value;
  const flow = readGoogleFlow(cookie, params.get("state"));
  if (!flow) return redirectTo("/login?google=failed", false);

  const failedPath = flow.mobileChallenge
    ? "quro://auth/callback?error=failed"
    : flow.linkSessionId
      ? "/settings?google=link-failed"
      : "/login?google=failed";
  const code = params.get("code");
  if (params.has("error") || !code || code.length > 4096) return redirectTo(failedPath);

  try {
    const session = flow.linkSessionId ? await getSessionFromRequest(req) : null;
    if (flow.linkSessionId && session?.id !== flow.linkSessionId) return redirectTo(failedPath);

    const identity = await getGoogleIdentity(code, flow);
    if (!identity) return redirectTo(failedPath);

    if (session) {
      const linked = await linkGoogleUser(identity, session);
      return redirectTo(linked ? "/settings?google=linked" : failedPath);
    }

    const userId = await findOrCreateGoogleUser(identity);
    if (!userId) {
      return redirectTo(
        flow.mobileChallenge ? "quro://auth/callback?error=link-required" : "/login?google=link-required"
      );
    }

    await getAppPool().query("UPDATE users SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ?", [userId]);
    const newSession = await createSession(userId, req.headers.get("user-agent") ?? undefined);

    if (flow.mobileChallenge) {
      const sealed = sealMobileAuthCode({
        sessionId: newSession.sessionId,
        token: newSession.token,
        challenge: flow.mobileChallenge,
      });
      return redirectTo(`quro://auth/callback?code=${encodeURIComponent(sealed)}`);
    }

    const response = redirectTo("/login/google/complete");
    const sessionCookie = getSessionCookieOptions(newSession.expiresAt);
    response.cookies.set(sessionCookie.name, newSession.token, sessionCookie);
    const completionCookie = googleCompletionCookie();
    response.cookies.set(completionCookie.name, newSession.sessionId, completionCookie);
    return response;
  } catch {
    console.error("[AUTH:GOOGLE] Could not complete sign-in");
    return redirectTo(failedPath);
  }
}
