import type { SslConfig } from "./types.js";

/**
 * Resolves PostgreSQL TLS configuration from `DATABASE_SSL`, `DATABASE_SSL_CA`,
 * and host inspection (localhost / Docker internal hosts disable TLS by default;
 * remote managed Postgres hosts enable TLS by default).
 */
export function resolvePostgresSsl(
  connectionString: string,
  env: Record<string, string | undefined> = process.env
): SslConfig {
  const sslMode = (env.DATABASE_SSL || "").toLowerCase().trim();
  if (sslMode === "disable" || sslMode === "false" || sslMode === "0") {
    return false;
  }

  const ca = env.DATABASE_SSL_CA?.replace(/\\n/g, "\n");
  if (sslMode === "verify-full" || sslMode === "verify-ca" || ca) {
    return {
      rejectUnauthorized: true,
      ...(ca ? { ca } : {}),
    };
  }

  if (sslMode === "require" || sslMode === "true" || sslMode === "1") {
    return { rejectUnauthorized: false };
  }

  const lower = connectionString.toLowerCase();
  const isLocalHost =
    lower.includes("@localhost") ||
    lower.includes("@127.0.0.1") ||
    lower.includes("@postgres:") ||
    lower.includes("@db:");

  return isLocalHost ? false : { rejectUnauthorized: false };
}
