import { env } from "@/server/env";

export function googleSignInEnabled(): boolean {
  return Boolean(env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET);
}

export function passwordSignInEnabled(): boolean {
  return !googleSignInEnabled() || env.GOOGLE_AUTH_MIGRATION_MODE === "true";
}
