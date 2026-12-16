import type { PgPoolClientLike, PgPoolLike, RlsSessionContext } from "./types.js";

const VALID_SETTING_NAME = /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/;

/**
 * Executes a callback inside an atomic PostgreSQL transaction (`BEGIN`/`COMMIT`/`ROLLBACK`).
 */
export async function withTransaction<T>(
  pool: PgPoolLike,
  fn: (client: PgPoolClientLike) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Runs a transaction with transaction-local (`is_local = true`) PostgreSQL RLS
 * session variables injected safely via parameterized `set_config()`.
 */
export async function withRlsContext<T>(
  pool: PgPoolLike,
  context: RlsSessionContext,
  fn: (client: PgPoolClientLike) => Promise<T>
): Promise<T> {
  const entries: Array<[string, string]> = [];

  if (context.userId) {
    entries.push(["app.current_user_id", context.userId]);
    entries.push(["request.jwt.claim.sub", context.userId]);
  }
  if (context.tenantId) {
    entries.push(["app.current_tenant_id", context.tenantId]);
  }
  if (context.role) {
    entries.push(["app.current_role", context.role]);
  }
  if (context.customClaims) {
    for (const [key, val] of Object.entries(context.customClaims)) {
      if (!VALID_SETTING_NAME.test(key)) {
        throw new Error(`Invalid PostgreSQL custom GUC setting name: "${key}".`);
      }
      entries.push([key, val]);
    }
  }

  return withTransaction(pool, async (client) => {
    for (const [name, value] of entries) {
      await client.query(`SELECT set_config($1, $2, true)`, [name, value]);
    }
    return fn(client);
  });
}
