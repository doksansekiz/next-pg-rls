# @doksansekiz/next-pg-rls

[![CI](https://github.com/doksansekiz/next-pg-rls/actions/workflows/ci.yml/badge.svg)](https://github.com/doksansekiz/next-pg-rls/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg)](https://www.typescriptlang.org/)

Serverless-ready **PostgreSQL Row-Level Security (RLS)**, atomic transaction, and connection-pool toolkit for **Next.js App Router** on **Vercel**, **Neon**, and **Supabase**.

## Features

- **Transaction-Scoped RLS Context:** `withRlsContext()` injects `app.current_user_id`, `app.current_tenant_id`, `app.current_role`, and `request.jwt.claim.sub` via parameterized `SELECT set_config(..., true)` so pooled connections never leak session claims.
- **Atomic Transactions:** `withTransaction()` guarantees `BEGIN`, `COMMIT` / `ROLLBACK`, and `client.release()`.
- **Serverless Pool Tuning:** `buildServerlessPoolConfig()` automatically sizes pools for `VERCEL=1` (`max: 5`, `allowExitOnIdle: true`, fast idle cleanup) vs dedicated Node servers.
- **Smart TLS Detection:** `resolvePostgresSsl()` supports `DATABASE_SSL` (`disable`, `require`, `verify-ca`, `verify-full`) and auto-toggles TLS between local/Docker Postgres and remote managed databases.

## Installation

```bash
npm install @doksansekiz/next-pg-rls
```

## Usage

```ts
import { Pool } from "pg";
import {
  buildServerlessPoolConfig,
  getSingletonPool,
  resolveDatabaseUrl,
  withRlsContext,
} from "@doksansekiz/next-pg-rls";

const pool = getSingletonPool(() => {
  const connectionString = resolveDatabaseUrl();
  return new Pool(buildServerlessPoolConfig({ connectionString, applicationName: "my-saas" }));
});

const devices = await withRlsContext(
  pool,
  { userId: session.userId, tenantId: session.orgId, role: session.role },
  async (client) => {
    const res = await client.query("SELECT id, brand, model FROM public.devices");
    return res.rows;
  }
);
```

## API Reference

| Export | Description |
| :--- | :--- |
| `withTransaction(pool, fn)` | Executes `fn` inside an atomic `BEGIN` / `COMMIT` / `ROLLBACK` block |
| `withRlsContext(pool, ctx, fn)` | Sets transaction-local PostgreSQL RLS GUCs safely via `set_config` |
| `buildServerlessPoolConfig(opts)` | Builds `pg` pool config tuned for Vercel serverless or Node servers |
| `resolveDatabaseUrl(env)` | Resolves `DATABASE_URL` or `POSTGRES_URL` |
| `resolvePostgresSsl(url, env)` | Resolves TLS/CA configuration for local vs managed Postgres |
| `getSingletonPool(factory, key)` | Global singleton cache safe across HMR and warm serverless invocations |

---

Built by **[DoksanSekiz Yazılım Hizmetleri](https://www.doksansekiz.net.tr)** · MIT License
