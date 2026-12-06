import { validateCsrf } from "@/server/auth/csrf";
import { SESSION_COOKIE_NAME, revokeSession } from "@/server/auth/session";
import { apiSuccess, apiError } from "@/server/api/response";
import { env } from "@/server/env";

export async function POST(req: Request) {
  try {
    const csrf = validateCsrf(req);
    if (!csrf.valid) {
      return apiError(csrf.error || "Forbidden", 403, "CSRF_ERROR");
    }

    const cookieHeader = req.headers.get("cookie") || "";
    const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE_NAME}=([^;]+)`));

    if (match) {
      try {
        const token = decodeURIComponent(match[1]);
        await revokeSession(token);
      } catch (err) {
        console.error("Error revoking session:", err);
      }
    }

    const res = apiSuccess({}, 200);
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: env.NODE_ENV === "production",
      maxAge: 0,
      expires: new Date(0),
    });

    return res;
  } catch (err) {
    console.error("Logout failed:", err);
    return apiError("Logout failed.", 500, "INTERNAL_ERROR");
  }
}
