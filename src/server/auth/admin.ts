import { getSessionFromRequest, type SessionData } from "@/server/auth/session";
import { apiError } from "@/server/api/response";

export class AdminForbiddenError extends Error {
  constructor(message = "Admin access required") {
    super(message);
    this.name = "AdminForbiddenError";
  }
}

/**
 * Guards routes and handlers requiring the admin role (Section 6).
 * Returns the validated session if the user has role === 'admin'.
 * Otherwise returns a 403 Forbidden response.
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
