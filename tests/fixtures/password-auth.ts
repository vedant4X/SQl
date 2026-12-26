import { afterAll, beforeAll } from "vitest";
import { env } from "@/server/env";

// Legacy password suites exercise the supported deployment without Google OAuth.
// Scope the configuration to the suite so local OAuth credentials cannot turn
// its requests into cutover responses. Google cutover is covered separately.
export function usePasswordAuth() {
  let originalConfig: Pick<
    typeof env,
    "GOOGLE_OAUTH_CLIENT_ID" | "GOOGLE_OAUTH_CLIENT_SECRET" | "GOOGLE_AUTH_MIGRATION_MODE"
  >;

  beforeAll(() => {
    originalConfig = {
      GOOGLE_OAUTH_CLIENT_ID: env.GOOGLE_OAUTH_CLIENT_ID,
      GOOGLE_OAUTH_CLIENT_SECRET: env.GOOGLE_OAUTH_CLIENT_SECRET,
      GOOGLE_AUTH_MIGRATION_MODE: env.GOOGLE_AUTH_MIGRATION_MODE,
    };
    env.GOOGLE_OAUTH_CLIENT_ID = undefined;
    env.GOOGLE_OAUTH_CLIENT_SECRET = undefined;
    env.GOOGLE_AUTH_MIGRATION_MODE = "false";
  });

  afterAll(() => {
    if (originalConfig) Object.assign(env, originalConfig);
  });
}
