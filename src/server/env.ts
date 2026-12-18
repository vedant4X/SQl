import { z } from "zod";

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    APP_BASE_URL: z.string().url("APP_BASE_URL must be a valid URL"),
    GOOGLE_OAUTH_CLIENT_ID: z.string().trim().transform((value) => value || undefined).optional(),
    GOOGLE_OAUTH_CLIENT_SECRET: z.string().trim().transform((value) => value || undefined).optional(),
    GOOGLE_AUTH_MIGRATION_MODE: z.enum(["true", "false"]).default("false"),
    MYSQL_HOST: z.string().min(1, "MYSQL_HOST is required"),
    MYSQL_PORT: z.coerce.number().int().positive().default(3306),
    MYSQL_SSL: z
      .preprocess((val) => {
        if (typeof val === "boolean") return val;
        if (typeof val === "string") return val.toLowerCase() === "true";
        return false;
      }, z.boolean())
      .default(false),
    MYSQL_SSL_CA: z.string().optional(),
    MYSQL_POOL_LIMIT: z.preprocess(
      (val) => (typeof val === "string" && val.trim() === "" ? undefined : val),
      z.coerce.number().int().min(1).max(20).optional()
    ),
    MYSQL_ADMIN_USER: z.string().min(1).optional(),
    MYSQL_ADMIN_PASSWORD: z.string().min(1).optional(),
    MYSQL_APP_DATABASE: z.string().min(1, "MYSQL_APP_DATABASE is required").default("quro_app"),
    MYSQL_APP_USER: z.string().min(1, "MYSQL_APP_USER is required"),
    MYSQL_APP_PASSWORD: z.string().min(1, "MYSQL_APP_PASSWORD is required"),
    MYSQL_RO_USER: z.string().min(1, "MYSQL_RO_USER is required"),
    MYSQL_RO_PASSWORD: z.string().min(1, "MYSQL_RO_PASSWORD is required"),
    MYSQL_JUDGE_USER: z.string().min(1).optional(),
    MYSQL_JUDGE_PASSWORD: z.string().min(1).optional(),
    MYSQL_RW_USER: z.string().min(1, "MYSQL_RW_USER is required"),
    MYSQL_RW_PASSWORD: z.string().min(1, "MYSQL_RW_PASSWORD is required"),
    MYSQL_SANDBOX_MGR_USER: z.string().min(1).optional(),
    MYSQL_SANDBOX_MGR_PASSWORD: z.string().min(1).optional(),
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
    OTP_HMAC_SECRET: z.string().min(32, "OTP_HMAC_SECRET must be at least 32 characters"),
    CRON_SECRET: z.string().min(32, "CRON_SECRET must be at least 32 characters"),
    TRUST_PROXY: z
      .preprocess((val) => {
        if (typeof val === "boolean") return val;
        if (typeof val === "string") return val.toLowerCase() === "true";
        return false;
      }, z.boolean())
      .default(false),
    EMAIL_PROVIDER: z.enum(["console", "file", "resend"]),
    EMAIL_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().min(1, "EMAIL_FROM is required"),
    STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
    MAX_ROW_LIMIT: z.coerce.number().int().positive().default(1000),
    MAX_QUERY_LENGTH: z.coerce.number().int().positive().default(10000),
    PLAYGROUND_STATEMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
    PLAYGROUND_MAX_STATEMENTS: z.coerce.number().int().positive().default(20),
    PLAYGROUND_USER_MAX_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
    PLAYGROUND_GUEST_MAX_BYTES: z.coerce.number().int().positive().default(2 * 1024 * 1024),
    PLAYGROUND_USER_MAX_TABLES: z.coerce.number().int().positive().default(15),
    PLAYGROUND_GUEST_MAX_TABLES: z.coerce.number().int().positive().default(5),
  })
  .superRefine((data, ctx) => {
    const googleConfigured = Boolean(data.GOOGLE_OAUTH_CLIENT_ID && data.GOOGLE_OAUTH_CLIENT_SECRET);
    if (!googleConfigured && (data.GOOGLE_OAUTH_CLIENT_ID || data.GOOGLE_OAUTH_CLIENT_SECRET || data.GOOGLE_AUTH_MIGRATION_MODE === "true")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Set both GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET to enable Google sign-in",
        path: ["GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET"],
      });
    }
    if (googleConfigured) {
      const baseUrl = URL.canParse(data.APP_BASE_URL) ? new URL(data.APP_BASE_URL) : null;
      const localhost = baseUrl?.hostname === "localhost" || baseUrl?.hostname === "127.0.0.1" || baseUrl?.hostname === "[::1]";
      if (!baseUrl || `${baseUrl.origin}/` !== baseUrl.href ||
          (baseUrl.protocol !== "https:" && !(baseUrl.protocol === "http:" && localhost && data.NODE_ENV !== "production"))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Google sign-in requires APP_BASE_URL to be an HTTPS origin or a local development HTTP origin",
          path: ["APP_BASE_URL"],
        });
      }
    }
    const hasAdmin = Boolean(data.MYSQL_ADMIN_USER && data.MYSQL_ADMIN_PASSWORD);
    const hasSandboxMgr = Boolean(data.MYSQL_SANDBOX_MGR_USER && data.MYSQL_SANDBOX_MGR_PASSWORD);
    if (!hasAdmin && !hasSandboxMgr) {
      if (!data.MYSQL_ADMIN_USER) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "MYSQL_ADMIN_USER (or MYSQL_SANDBOX_MGR_USER) is required",
          path: ["MYSQL_ADMIN_USER"],
        });
      }
      if (!data.MYSQL_ADMIN_PASSWORD) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "MYSQL_ADMIN_PASSWORD (or MYSQL_SANDBOX_MGR_PASSWORD) is required",
          path: ["MYSQL_ADMIN_PASSWORD"],
        });
      }
    }
    if (data.NODE_ENV === "production") {
      if (!data.MYSQL_SSL) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "MYSQL_SSL must be true in production",
          path: ["MYSQL_SSL"],
        });
      }
      if (data.EMAIL_PROVIDER === "console" || data.EMAIL_PROVIDER === "file") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `EMAIL_PROVIDER cannot be '${data.EMAIL_PROVIDER}' in production`,
          path: ["EMAIL_PROVIDER"],
        });
      }
      if (data.EMAIL_PROVIDER === "resend" && (!data.EMAIL_API_KEY || data.EMAIL_API_KEY.trim() === "")) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "EMAIL_API_KEY is required in production when EMAIL_PROVIDER is resend",
          path: ["EMAIL_API_KEY"],
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(rawEnv);
  if (!result.success) {
    const errorDetails = result.error.issues.map((issue) => {
      const field = issue.path.join(".") || "unknown";
      return `${field}: ${issue.message}`;
    });
    const message = `Environment validation failed:\n  ${errorDetails.join("\n  ")}`;
    console.error(message);
    throw new Error(message);
  }
  return result.data;
}

// Singleton parsed env for runtime use across server modules.
// Lazy evaluation prevents errors during build or test execution when process.env is mocked.
let _env: Env | null = null;

export const env: Env = new Proxy({} as Env, {
  get(_target, prop: string) {
    if (!_env) {
      _env = parseEnv(process.env);
    }
    return (_env as unknown as Record<string, unknown>)[prop];
  },
  set(_target, prop: string, value: unknown) {
    if (!_env) {
      _env = parseEnv(process.env);
    }
    (_env as unknown as Record<string, unknown>)[prop] = value;
    return true;
  },
});
