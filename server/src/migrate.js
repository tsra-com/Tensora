// Plain SQL migration runner: applies migrations/*.sql in order, once each.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export async function migrate(db, log = () => {}) {
  await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
  const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = await readFile(path.join(dir, f), "utf8");
    await db.tx(async (q) => {
      for (const stmt of splitSql(sql)) await q.query(stmt);
      await q.query("INSERT INTO schema_migrations(name) VALUES ($1)", [f]);
    });
    log(`migrated ${f}`);
  }
}

function splitSql(sql) {
  return sql
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean);
}

// CLI: node src/migrate.js
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import("./config.js");
  const { createDb } = await import("./db.js");
  const cfg = loadConfig();
  const db = await createDb(cfg.DATABASE_URL);
  await migrate(db, console.log);
  await db.close();
}
