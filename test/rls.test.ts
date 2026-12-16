import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildServerlessPoolConfig,
  getSingletonPool,
  resolveDatabaseUrl,
  resolvePostgresSsl,
  withRlsContext,
  withTransaction,
  type PgPoolClientLike,
  type PgPoolLike,
} from "../src/index.js";

function createMockPool() {
  const executed: Array<{ text: string; values?: unknown[] }> = [];
  let released = 0;

  const client: PgPoolClientLike = {
    async query<T = Record<string, unknown>>(text: string, values?: unknown[]) {
      executed.push({ text, values });
      return { rows: [] as T[], rowCount: 0 };
    },
    release() {
      released += 1;
    },
  };

  const pool: PgPoolLike = {
    async query<T = Record<string, unknown>>(text: string, values?: unknown[]) {
      executed.push({ text, values });
      return { rows: [] as T[], rowCount: 0 };
    },
    async connect() {
      return client;
    },
  };

  return { pool, executed, getReleased: () => released };
}

describe("@doksansekiz/next-pg-rls", () => {
  it("commits on success and rolls back on error while always releasing client", async () => {
    const ok = createMockPool();
    const res = await withTransaction(ok.pool, async (client) => {
      await client.query("SELECT 1");
      return 42;
    });
    assert.equal(res, 42);
    assert.deepEqual(
      ok.executed.map((q) => q.text),
      ["BEGIN", "SELECT 1", "COMMIT"]
    );
    assert.equal(ok.getReleased(), 1);

    const fail = createMockPool();
    await assert.rejects(
      () =>
        withTransaction(fail.pool, async () => {
          throw new Error("boom");
        }),
      /boom/
    );
    assert.deepEqual(
      fail.executed.map((q) => q.text),
      ["BEGIN", "ROLLBACK"]
    );
    assert.equal(fail.getReleased(), 1);
  });

  it("injects parameterized transaction-local RLS settings via set_config", async () => {
    const mock = createMockPool();
    await withRlsContext(
      mock.pool,
      {
        userId: "user-123",
        tenantId: "org-456",
        role: "owner",
        customClaims: { "app.branch_id": "branch-7" },
      },
      async (client) => {
        await client.query("SELECT * FROM devices");
      }
    );

    assert.deepEqual(mock.executed, [
      { text: "BEGIN", values: undefined },
      { text: "SELECT set_config($1, $2, true)", values: ["app.current_user_id", "user-123"] },
      { text: "SELECT set_config($1, $2, true)", values: ["request.jwt.claim.sub", "user-123"] },
      { text: "SELECT set_config($1, $2, true)", values: ["app.current_tenant_id", "org-456"] },
      { text: "SELECT set_config($1, $2, true)", values: ["app.current_role", "owner"] },
      { text: "SELECT set_config($1, $2, true)", values: ["app.branch_id", "branch-7"] },
      { text: "SELECT * FROM devices", values: undefined },
      { text: "COMMIT", values: undefined },
    ]);

    await assert.rejects(() =>
      withRlsContext(
        mock.pool,
        { customClaims: { "invalid;sql": "x" } },
        async () => undefined
      )
    );
  });

  it("resolves SSL modes and serverless Vercel pool defaults", () => {
    assert.equal(resolvePostgresSsl("postgresql://u:p@localhost:5432/db", {}), false);
    assert.equal(resolvePostgresSsl("postgresql://u:p@postgres:5432/db", {}), false);
    assert.deepEqual(resolvePostgresSsl("postgresql://u:p@ep.neon.tech/db", {}), {
      rejectUnauthorized: false,
    });
    assert.deepEqual(
      resolvePostgresSsl("postgresql://u:p@ep.neon.tech/db", {
        DATABASE_SSL: "verify-full",
        DATABASE_SSL_CA: "CERT_DATA",
      }),
      { rejectUnauthorized: true, ca: "CERT_DATA" }
    );

    assert.equal(
      resolveDatabaseUrl({ POSTGRES_URL: "postgresql://pg-url" }),
      "postgresql://pg-url"
    );

    const vercelCfg = buildServerlessPoolConfig({
      connectionString: "postgresql://u:p@ep.neon.tech/db",
      env: { VERCEL: "1" },
    });
    assert.equal(vercelCfg.max, 5);
    assert.equal(vercelCfg.idleTimeoutMillis, 10_000);
    assert.equal(vercelCfg.allowExitOnIdle, true);

    const nodeCfg = buildServerlessPoolConfig({
      connectionString: "postgresql://u:p@localhost:5432/db",
      env: {},
    });
    assert.equal(nodeCfg.max, 20);
    assert.equal(nodeCfg.allowExitOnIdle, false);

    let creations = 0;
    const key = `__testPool_${Date.now()}`;
    const p1 = getSingletonPool(() => ({ id: ++creations }), key);
    const p2 = getSingletonPool(() => ({ id: ++creations }), key);
    assert.equal(p1, p2);
    assert.equal(creations, 1);
  });
});
