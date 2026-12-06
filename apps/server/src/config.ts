// The only module that reads process.env. See docs/ARCHITECTURE.md §6.9.
import { SESSION_CREATE_PER_MINUTE } from "@card-32/protocol";
import { z } from "zod";

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;
const DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65_535).default(5000),
  HOST: z.string().min(1).default("0.0.0.0"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  ALLOWED_ORIGINS: z.string().optional(),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
  TRUST_PROXY: z.stringbool().default(false),
  SESSIONS_PER_MINUTE: z.coerce.number().int().min(1).default(SESSION_CREATE_PER_MINUTE),
});

export interface Config {
  readonly port: number;
  readonly host: string;
  readonly nodeEnv: "development" | "production" | "test";
  readonly allowedOrigins: readonly string[];
  readonly logLevel: (typeof LOG_LEVELS)[number];
  readonly trustProxy: boolean;
  /** `POST /sessions` requests allowed per IP per minute. */
  readonly sessionsPerMinute: number;
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new ConfigError(`Invalid environment:\n${problems.join("\n")}`);
  }
  const e = parsed.data;

  const origins = (e.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (origins.length === 0 && e.NODE_ENV === "production") {
    throw new ConfigError("Invalid environment:\n  ALLOWED_ORIGINS: required in production");
  }

  return {
    port: e.PORT,
    host: e.HOST,
    nodeEnv: e.NODE_ENV,
    allowedOrigins: origins.length > 0 ? origins : DEV_ORIGINS,
    logLevel: e.LOG_LEVEL,
    trustProxy: e.TRUST_PROXY,
    sessionsPerMinute: e.SESSIONS_PER_MINUTE,
  };
}
