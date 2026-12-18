import { NextRequest, NextResponse } from "next/server";
import { beginGoogleFlow, googleFlowCookie, isValidPkceChallenge } from "@/server/auth/google";
import { getClientIp } from "@/server/auth/ip";
import { googleSignInEnabled } from "@/server/auth/methods";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { env } from "@/server/env";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  if (!googleSignInEnabled()) {
    return NextResponse.redirect(new URL("/login?google=failed", env.APP_BASE_URL), {
      status: 303,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const challenge = req.nextUrl.searchParams.get("challenge");
  if (!isValidPkceChallenge(challenge)) {
    return NextResponse.redirect("quro://auth/callback?error=invalid_challenge", {
      status: 303,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const rate = await checkRateLimit(`google:ip:${getClientIp(req)}`, 20, 15 * 60);
  if (!rate.allowed) {
    return NextResponse.redirect("quro://auth/callback?error=rate_limited", {
      status: 303,
      headers: { "Cache-Control": "no-store" },
    });
  }

  const { authorizationUrl, cookieValue } = beginGoogleFlow(null, challenge);
  const response = NextResponse.redirect(authorizationUrl, {
    status: 303,
    headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
  });
  const cookie = googleFlowCookie();
  response.cookies.set(cookie.name, cookieValue, cookie);
  return response;
}
