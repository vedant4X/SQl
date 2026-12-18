import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GoogleSignInComplete } from "@/components/auth/google-sign-in-complete";
import { googleCompletionCookie } from "@/server/auth/google";
import { getSessionCookieName, SESSION_COOKIE_NAME, validateSession } from "@/server/auth/session";

export default async function GoogleSignInCompletePage() {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(getSessionCookieName())?.value ??
    cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await validateSession(token) : null;
  if (!session) redirect("/login");
  if (cookieStore.get(googleCompletionCookie().name)?.value !== session.id) redirect("/dashboard");

  return <GoogleSignInComplete />;
}
