// Database access. Production uses PostgreSQL (node-postgres). Local dev and tests can use
// PGlite (Postgres compiled to WASM, in-process) by leaving DATABASE_URL empty or "pglite:<dir>".
import pg from "pg";

/**
 * @typedef {{ query: (text: string, params?: any[]) => Promise<{ rows: any[], rowCount: number }> }} Queryable
 * @typedef {Queryable & { tx: <T>(fn: (q: Queryable) => Promise<T>) => Promise<T>, close: () => Promise<void>, kind: string,
 *   withLock: <T>(key: number, fn: () => Promise<T>) => Promise<T|undefined> }} Db
 */

/** @returns {Promise<Db>} */
export async function createDb(url = "") {
  if (!url || url.startsWith("pglite:")) return createPglite(url.slice("pglite:".length));
  return createPg(url);
}

async function createPg(url) {
  // Parse BIGINT (int8) as JS number is unsafe; keep as string and convert explicitly with BigInt where needed.
  const pool = new pg.Pool({ connectionString: url, max: 10, ssl: /sslmode=require/.test(url) ? { rejectUnauthorized: false } : undefined });
  const q = (text, params) => pool.query(text, params);
  return {
    kind: "postgres",
    query: q,
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const res = await fn({ query: (t, p) => client.query(t, p) });
        await client.query("COMMIT");
        return res;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    async withLock(key, fn) {
      const client = await pool.connect();
      try {
        const { rows } = await client.query("SELECT pg_try_advisory_lock($1) AS ok", [key]);
        if (!rows[0].ok) return undefined;
        try {
          return await fn();
        } finally {
          await client.query("SELECT pg_advisory_unlock($1)", [key]);
        }
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

async function createPglite(dir) {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = dir ? new PGlite(dir) : new PGlite();
  await db.waitReady;
  // PGlite runs one statement stream; serialize transactions with a simple promise queue.
  let chain = Promise.resolve();
  const serial = (fn) => {
    const p = chain.then(fn, fn);
    chain = p.catch(() => {});
    return p;
  };
  const norm = (r) => ({ rows: r.rows, rowCount: r.affectedRows ?? r.rows.length });
  return {
    kind: "pglite",
    query: (t, p) => serial(() => db.query(t, p).then(norm)),
    tx: (fn) => serial(() => db.transaction((tx) => fn({ query: (t, p) => tx.query(t, p).then(norm) }))),
    withLock: async (_key, fn) => fn(),
    close: () => db.close(),
  };
}
