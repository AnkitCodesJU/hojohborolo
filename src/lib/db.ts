import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

export class DatabaseConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseConfigError";
  }
}

const globalForPg = globalThis as unknown as {
  __hojohboroloPool?: Pool;
};

function createPool(): Pool {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new DatabaseConfigError(
      "DATABASE_URL is not configured. Set it in .env.local or environment variables."
    );
  }

  const isLocal =
    databaseUrl.includes("localhost") ||
    databaseUrl.includes("127.0.0.1") ||
    databaseUrl.includes("@postgres:");
  const sslSetting = process.env.DATABASE_SSL ?? "auto";
  const useSsl =
    sslSetting === "true" || (sslSetting !== "false" && !isLocal);

  return new Pool({
    connectionString: databaseUrl,
    max: process.env.VERCEL ? 2 : 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 8_000,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });
}

export function getPool(): Pool {
  if (!globalForPg.__hojohboroloPool) {
    globalForPg.__hojohboroloPool = createPool();
  }
  return globalForPg.__hojohboroloPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
