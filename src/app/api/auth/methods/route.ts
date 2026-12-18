import { apiSuccess } from "@/server/api/response";
import { googleSignInEnabled, passwordSignInEnabled } from "@/server/auth/methods";

export const dynamic = "force-dynamic";

export async function GET() {
  return apiSuccess(
    {
      googleSignIn: googleSignInEnabled(),
      passwordSignIn: passwordSignInEnabled(),
    },
    200,
    { "Cache-Control": "no-store" }
  );
}
