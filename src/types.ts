export interface PgQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount?: number | null;
}

export interface PgQueryable {
  query<T = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<PgQueryResult<T>>;
}

export interface PgPoolClientLike extends PgQueryable {
  release(err?: Error | boolean): void;
}

export interface PgPoolLike extends PgQueryable {
  connect(): Promise<PgPoolClientLike>;
}

export type SslConfig =
  | false
  | {
      rejectUnauthorized: boolean;
      ca?: string;
    };

export interface RlsSessionContext {
  userId?: string | null;
  tenantId?: string | null;
  role?: string | null;
  /** Additional validated `<namespace>.<key>` PostgreSQL session settings. */
  customClaims?: Record<string, string>;
}

export interface ServerlessPoolOptions {
  connectionString: string;
  env?: Record<string, string | undefined>;
  applicationName?: string;
  statementTimeoutMs?: number;
  idleInTransactionTimeoutMs?: number;
  connectionTimeoutMs?: number;
}

export interface ServerlessPoolConfig {
  connectionString: string;
  ssl: SslConfig;
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
  statement_timeout: number;
  idle_in_transaction_session_timeout: number;
  allowExitOnIdle: boolean;
  application_name: string;
}
