import "server-only";
import { z } from "zod";
import type { DeploymentEnvironment, DeploymentInfo } from "@/types/operations";

const databaseEnvSchema = z.object({
  MONGODB_URI: z
    .string({ error: "MONGODB_URI is required" })
    .trim()
    .refine(
      (value) =>
        value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
      "MONGODB_URI must start with mongodb:// or mongodb+srv://",
    ),
  MONGODB_DB_NAME: z
    .string({ error: "MONGODB_DB_NAME is required" })
    .trim()
    .min(1, "MONGODB_DB_NAME is required"),
});

const sessionEnvSchema = z.object({
  SESSION_SECRET: z
    .string({ error: "SESSION_SECRET is required" })
    .min(32, "SESSION_SECRET must be at least 32 characters long"),
});

const authEnvSchema = sessionEnvSchema.extend({
  ADMIN_PASSWORD_HASH: z
    .string({ error: "ADMIN_PASSWORD_HASH is required" })
    .regex(
      /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
      "ADMIN_PASSWORD_HASH must be a bcrypt hash (check that each $ is escaped as \\$ in .env files)",
    ),
});

const rateLimitEnvSchema = z.object({
  UPSTASH_REDIS_REST_URL: z
    .url({
      protocol: /^https?$/,
      error: "UPSTASH_REDIS_REST_URL must be a valid https URL",
    })
    .refine(
      (value) =>
        value.startsWith("https://") ||
        (process.env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(value)),
      "UPSTASH_REDIS_REST_URL must use https, except http://localhost outside production",
    ),
  UPSTASH_REDIS_REST_TOKEN: z
    .string({ error: "UPSTASH_REDIS_REST_TOKEN is required" })
    .trim()
    .min(1, "UPSTASH_REDIS_REST_TOKEN is required"),
});

const webhookEnvSchema = z
  .object({
    WEBHOOK_URL: z.url({
      protocol: /^https?$/,
      error: "WEBHOOK_URL must be a valid http(s) URL",
    }),
    WEBHOOK_SIGNING_SECRET: z
      .string()
      .min(32, "WEBHOOK_SIGNING_SECRET must be at least 32 characters long")
      .optional(),
    NODE_ENV: z.string().optional(),
  })
  // Lead details must not travel unencrypted once the app is live.
  .refine(
    (env) => env.NODE_ENV !== "production" || env.WEBHOOK_URL.startsWith("https://"),
    "WEBHOOK_URL must use https in production",
  )
  .transform(({ WEBHOOK_URL, WEBHOOK_SIGNING_SECRET }) => ({
    WEBHOOK_URL,
    WEBHOOK_SIGNING_SECRET,
  }));

const cronEnvSchema = z.object({
  // Vercel sends it in a header, so it can't contain spaces or line breaks.
  CRON_SECRET: z
    .string({ error: "CRON_SECRET is required" })
    .min(16, "CRON_SECRET must be at least 16 characters long")
    .regex(/^[\x21-\x7e]+$/, "CRON_SECRET must not contain spaces or line breaks"),
});

export type DatabaseEnv = z.infer<typeof databaseEnvSchema>;
export type SessionEnv = z.infer<typeof sessionEnvSchema>;
export type AuthEnv = z.infer<typeof authEnvSchema>;
export type RateLimitEnv = z.infer<typeof rateLimitEnvSchema>;
export type WebhookEnv = z.output<typeof webhookEnvSchema>;
export type CronEnv = z.infer<typeof cronEnvSchema>;

export interface ClientIpConfig {
  /** Header set by a proxy we trust to overwrite client-supplied values, or null if there is none. */
  trustedHeader: string | null;
  /** Lets `next dev` work without a proxy by treating every local request as one client. */
  allowLocalFallback: boolean;
}

function parseEnv<T extends z.ZodType>(schema: T, group: string): z.infer<T> {
  const env =
    group === "rate limiting"
      ? {
          ...process.env,
          UPSTASH_REDIS_REST_URL:
            process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL,
          UPSTASH_REDIS_REST_TOKEN:
            process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN,
        }
      : process.env;
  const result = schema.safeParse(env);

  if (!result.success) {
    // Only field names and rule messages are reported, never the values themselves.
    const problems = result.error.issues
      .map((issue) => `  - ${issue.message}`)
      .join("\n");
    throw new Error(
      `Invalid ${group} environment variables:\n${problems}\nSee .env.example for the required variables.`,
    );
  }

  return result.data;
}

export function getDatabaseEnv(): DatabaseEnv {
  return parseEnv(databaseEnvSchema, "database");
}

/** Only what is needed to sign and verify session tokens. */
export function getSessionEnv(): SessionEnv {
  return parseEnv(sessionEnvSchema, "session");
}

/** Everything needed to log the admin in: the password hash and the session secret. */
export function getAuthEnv(): AuthEnv {
  return parseEnv(authEnvSchema, "authentication");
}

export function getRateLimitEnv(): RateLimitEnv {
  return parseEnv(rateLimitEnvSchema, "rate limiting");
}

export function getWebhookEnv(): WebhookEnv {
  return parseEnv(webhookEnvSchema, "webhook");
}

export function getCronEnv(): CronEnv {
  return parseEnv(cronEnvSchema, "scheduled job");
}

const VERCEL_ENVIRONMENTS: readonly DeploymentEnvironment[] = ["production", "preview", "development"];

/**
 * Where this server runs, from the system variables Vercel sets on every
 * deployment (VERCEL_ENV, VERCEL_GIT_COMMIT_SHA, VERCEL_GIT_COMMIT_REF).
 * Anywhere else it is "local". None of these values are secret.
 */
export function getDeploymentInfo(): DeploymentInfo {
  const vercelEnv = process.env.VERCEL_ENV as DeploymentEnvironment | undefined;
  const environment = vercelEnv && VERCEL_ENVIRONMENTS.includes(vercelEnv) ? vercelEnv : "local";
  const commit = process.env.VERCEL_GIT_COMMIT_SHA?.trim();

  return {
    environment,
    commit: commit ? commit.slice(0, 7) : null,
    branch: process.env.VERCEL_GIT_COMMIT_REF?.trim() || null,
  };
}

export function getClientIpConfig(): ClientIpConfig {
  const customHeader = process.env.TRUSTED_IP_HEADER?.trim().toLowerCase();

  // Vercel overwrites client-supplied forwarding headers at its edge, and
  // x-vercel-forwarded-for keeps the real client IP even if another proxy
  // rewrites X-Forwarded-For. Vercel sets VERCEL=1 in every deployment.
  const vercelHeader =
    process.env.VERCEL === "1" ? "x-vercel-forwarded-for" : null;

  return {
    trustedHeader: customHeader || vercelHeader,
    allowLocalFallback: process.env.NODE_ENV === "development",
  };
}
