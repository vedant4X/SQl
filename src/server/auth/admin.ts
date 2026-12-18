import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getSessionCookieName,
  getSessionFromRequest,
  SESSION_COOKIE_NAME,
  validateSession,
  type SessionData,
} from "@/server/auth/session";
import { apiError } from "@/server/api/response";

export class AdminForbiddenError extends Error {
  constructor(message = "Admin access required") {
    super(message);
    this.name = "AdminForbiddenError";
  }
}

/**
 * Guards API routes requiring the admin role (Section 6).
 * Returns the validated session if the user has role === 'admin'.
 * Otherwise returns a 401 Unauthorized or 403 Forbidden response.
 */
export async function requireAdmin(
  req: Request
): Promise<{ session: SessionData } | { errorResponse: Response }> {
  const session = await getSessionFromRequest(req);

  if (!session) {
    return {
      errorResponse: apiError("Authentication required", 401, "UNAUTHORIZED"),
    };
  }

  if (session.user.role !== "admin") {
    return {
      errorResponse: apiError("Admin privileges required", 403, "FORBIDDEN"),
    };
  }

  return { session };
}

/**
 * Guards Next.js Server Component pages requiring the admin role.
 * - Signed-out visitors are redirected to /login.
 * - Authenticated non-admin users receive { authorized: false, session } so the page renders a 403 state without loading admin data.
 * - Admins receive { authorized: true, session }.
 */
export async function requireAdminPage(): Promise<
  { authorized: true; session: SessionData } | { authorized: false; session: SessionData }
> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await validateSession(token) : null;

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "admin") {
    return { authorized: false, session };
  }

  return { authorized: true, session };
}
