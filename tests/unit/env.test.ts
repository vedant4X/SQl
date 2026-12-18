import { describe, it, expect } from "vitest";
import { parseEnv } from "@/server/env";

const baseValidEnv = {
  NODE_ENV: "development",
  APP_BASE_URL: "http://localhost:3000",
  MYSQL_HOST: "localhost",
  MYSQL_PORT: "3306",
  MYSQL_SSL: "false",
  MYSQL_ADMIN_USER: "root",
  MYSQL_ADMIN_PASSWORD: "secret_admin_password",
  MYSQL_APP_DATABASE: "quro_app",
  MYSQL_APP_USER: "quro_app_user",
  MYSQL_APP_PASSWORD: "secret_app_password",
  MYSQL_RO_USER: "quro_ro_user",
  MYSQL_RO_PASSWORD: "secret_ro_password",
  MYSQL_RW_USER: "quro_rw_user",
  MYSQL_RW_PASSWORD: "secret_rw_password",
  SESSION_SECRET: "this_is_a_very_long_session_secret_32_bytes_min",
  OTP_HMAC_SECRET: "this_is_a_very_long_otp_hmac_secret_32_bytes_min",
  CRON_SECRET: "this_is_a_very_long_cron_secret_32_bytes_min",
  TRUST_PROXY: "false",
  EMAIL_PROVIDER: "console",
  EMAIL_FROM: "test@quro.dev",
  STATEMENT_TIMEOUT_MS: "5000",
  MAX_ROW_LIMIT: "1000",
  MAX_QUERY_LENGTH: "10000",
};

describe("Environment Validation (src/server/env.ts)", () => {
  it("case 1: parses valid development environment with defaults applied", () => {
    const parsed = parseEnv(baseValidEnv);
    expect(parsed.MYSQL_PORT).toBe(3306);
    expect(parsed.MYSQL_SSL).toBe(false);
    expect(parsed.MYSQL_APP_DATABASE).toBe("quro_app");
    expect(parsed.STATEMENT_TIMEOUT_MS).toBe(5000);
    expect(parsed.MAX_ROW_LIMIT).toBe(1000);
    expect(parsed.MAX_QUERY_LENGTH).toBe(10000);
    expect(parsed.NODE_ENV).toBe("development");
  });

  it("case 2: throws descriptive error when required variable is missing", () => {
    const invalid = { ...baseValidEnv, MYSQL_HOST: "" };
    expect(() => parseEnv(invalid)).toThrowError(/MYSQL_HOST/);
  });

  it("case 3: rejects SESSION_SECRET shorter than 32 characters", () => {
    const invalid = { ...baseValidEnv, SESSION_SECRET: "too_short_secret" };
    expect(() => parseEnv(invalid)).toThrowError(/SESSION_SECRET/);
  });

  it("case 4: rejects OTP_HMAC_SECRET shorter than 32 characters", () => {
    const invalid = { ...baseValidEnv, OTP_HMAC_SECRET: "short_secret" };
    expect(() => parseEnv(invalid)).toThrowError(/OTP_HMAC_SECRET/);
  });

  it("case 5: rejects invalid URL for APP_BASE_URL", () => {
    const invalid = { ...baseValidEnv, APP_BASE_URL: "not-a-valid-url" };
    expect(() => parseEnv(invalid)).toThrowError(/APP_BASE_URL/);
  });

  it("case 6: refuses to start in production if MYSQL_SSL is not true", () => {
    const prodEnv = {
      ...baseValidEnv,
      NODE_ENV: "production",
      MYSQL_SSL: "false",
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: "re_valid_api_key_123",
    };
    expect(() => parseEnv(prodEnv)).toThrowError(/MYSQL_SSL must be true in production/);
  });

  it("case 7: refuses to start in production if EMAIL_PROVIDER is console or file", () => {
    const prodWithConsole = {
      ...baseValidEnv,
      NODE_ENV: "production",
      MYSQL_SSL: "true",
      EMAIL_PROVIDER: "console",
    };
    expect(() => parseEnv(prodWithConsole)).toThrowError(
      /EMAIL_PROVIDER cannot be 'console' in production/
    );

    const prodWithFile = {
      ...baseValidEnv,
      NODE_ENV: "production",
      MYSQL_SSL: "true",
      EMAIL_PROVIDER: "file",
    };
    expect(() => parseEnv(prodWithFile)).toThrowError(
      /EMAIL_PROVIDER cannot be 'file' in production/
    );
  });

  it("case 8: accepts valid production configuration with SSL and Resend", () => {
    const validProd = {
      ...baseValidEnv,
      NODE_ENV: "production",
      MYSQL_SSL: "true",
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: "re_valid_resend_api_key_12345",
    };
    const parsed = parseEnv(validProd);
    expect(parsed.NODE_ENV).toBe("production");
    expect(parsed.MYSQL_SSL).toBe(true);
    expect(parsed.EMAIL_PROVIDER).toBe("resend");
  });

  it("case 9: parses optional MYSQL_SSL_CA and MYSQL_POOL_LIMIT overrides", () => {
    const withSslAndPool = {
      ...baseValidEnv,
      NODE_ENV: "production",
      MYSQL_SSL: "true",
      MYSQL_SSL_CA: "-----BEGIN CERTIFICATE-----\\nABC\\n-----END CERTIFICATE-----",
      MYSQL_POOL_LIMIT: "2",
      EMAIL_PROVIDER: "resend",
      EMAIL_API_KEY: "re_valid_resend_api_key_12345",
    };
    const parsed = parseEnv(withSslAndPool);
    expect(parsed.MYSQL_POOL_LIMIT).toBe(2);
    expect(parsed.MYSQL_SSL_CA).toContain("BEGIN CERTIFICATE");

    const emptyPoolLimit = parseEnv({ ...baseValidEnv, MYSQL_POOL_LIMIT: "" });
    expect(emptyPoolLimit.MYSQL_POOL_LIMIT).toBeUndefined();

    const withSandboxMgrOnly = parseEnv({
      ...baseValidEnv,
      MYSQL_ADMIN_USER: undefined,
      MYSQL_ADMIN_PASSWORD: undefined,
      MYSQL_SANDBOX_MGR_USER: "quro_sandbox_mgr",
      MYSQL_SANDBOX_MGR_PASSWORD: "sandbox_mgr_password_123",
    });
    expect(withSandboxMgrOnly.MYSQL_SANDBOX_MGR_USER).toBe("quro_sandbox_mgr");
  });

  it("requires both Google OAuth credentials and a valid callback origin when enabling Google sign-in", () => {
    const withGoogle = {
      ...baseValidEnv,
      GOOGLE_OAUTH_CLIENT_ID: "test.apps.googleusercontent.com",
      GOOGLE_OAUTH_CLIENT_SECRET: "test-secret",
    };
    expect(parseEnv(withGoogle).GOOGLE_AUTH_MIGRATION_MODE).toBe("false");
    expect(() => parseEnv({ ...withGoogle, GOOGLE_OAUTH_CLIENT_SECRET: "" })).toThrow(/Set both/);
    expect(() => parseEnv({ ...withGoogle, APP_BASE_URL: "http://nuro.example" })).toThrow(/HTTPS origin/);
    expect(() => parseEnv({ ...withGoogle, APP_BASE_URL: "https://nuro.example/profile" })).toThrow(/HTTPS origin/);
  });
});
