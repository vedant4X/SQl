import { getSessionFromRequest } from "@/server/auth/session";
import { apiSuccess } from "@/server/api/response";

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);

  if (!session) {
    return apiSuccess({ user: null }, 200);
  }

  return apiSuccess({ user: session.user }, 200);
}
