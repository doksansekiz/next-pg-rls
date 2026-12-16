import { resolvePostgresSsl } from "./ssl.js";
import type { ServerlessPoolConfig, ServerlessPoolOptions } from "./types.js";

/**
 * Resolves the primary PostgreSQL connection URL (`DATABASE_URL` > `POSTGRES_URL`).
 */
export function resolveDatabaseUrl(
  env: Record<string, string | undefined> = process.env
): string {
  return env.DATABASE_URL?.trim() || env.POSTGRES_URL?.trim() || "";
}

/**
 * Produces a connection-pool configuration tuned for either Vercel serverless
 * functions (`VERCEL=1`: small pool, fast idle release) or long-lived Node servers.
 */
export function buildServerlessPoolConfig(
  options: ServerlessPoolOptions
): ServerlessPoolConfig {
  const env = options.env ?? process.env;
  const isVercel = env.VERCEL === "1";
  const defaultMax = isVercel ? 5 : 20;
  const parsedMax = Number(env.DATABASE_POOL_MAX || defaultMax);
  const max = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : defaultMax;

  return {
    connectionString: options.connectionString,
    ssl: resolvePostgresSsl(options.connectionString, env),
    max,
    idleTimeoutMillis: isVercel ? 10_000 : 30_000,
    connectionTimeoutMillis: options.connectionTimeoutMs ?? 10_000,
    statement_timeout: options.statementTimeoutMs ?? 30_000,
    idle_in_transaction_session_timeout: options.idleInTransactionTimeoutMs ?? 15_000,
    allowExitOnIdle: isVercel,
    application_name: options.applicationName ?? "next-pg-rls",
  };
}

/**
 * Stores and returns a global singleton pool across Next.js HMR reloads and warm
 * serverless container invocations.
 */
export function getSingletonPool<T>(
  factory: () => T,
  globalKey = "__nextPgRlsPool"
): T {
  const g = globalThis as Record<string, unknown>;
  if (!g[globalKey]) {
    g[globalKey] = factory();
  }
  return g[globalKey] as T;
}
