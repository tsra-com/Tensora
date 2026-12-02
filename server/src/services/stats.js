// Public stats for the Analytics page, computed from real database rows.
import { big, fmtCredits } from "../lib/util.js";

export async function stats(db, cfg, tsra) {
  const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
  const gpu = await one(`SELECT COALESCE(SUM(charged_total),0) AS charged, COUNT(*) FILTER (WHERE status='running') AS running FROM instances`);
  const secs = await one(
    `SELECT COALESCE(SUM((r.body->>'seconds')::numeric * COALESCE((r.body->>'count')::numeric,1)),0) AS s FROM receipts r WHERE r.kind='gpu_seconds'`,
  );
  const outs = await db.query(`SELECT m.type, COUNT(*) AS n FROM outputs o JOIN models m ON m.id=o.model_id WHERE o.status='completed' GROUP BY m.type`);
  const users = await one(`SELECT COUNT(*) AS n FROM users`);
  const dep = await one(`SELECT COALESCE(SUM(credits),0) AS c, COUNT(*) AS n FROM deposits`);
  const roots = await db.query(`SELECT hour, root, count, chain_tx FROM receipt_roots ORDER BY hour DESC LIMIT 24`);
  const hourly = await db.query(
    `SELECT date_trunc('hour', created_at) AS h, COUNT(*) AS n FROM receipts WHERE created_at > now() - interval '7 days' GROUP BY 1 ORDER BY 1`,
  );
  return {
    brand: cfg.BRAND_NAME,
    gpuHoursRented: +(Number(secs.s) / 3600).toFixed(2),
    gpusRunningNow: Number(gpu.running),
    gpuCreditsCharged: fmtCredits(big(gpu.charged)),
    outputsByType: Object.fromEntries(outs.rows.map((r) => [r.type, Number(r.n)])),
    wallets: Number(users.n),
    deposits: { count: Number(dep.n), credits: fmtCredits(big(dep.c)) },
    receiptsPerHour: hourly.rows.map((r) => ({ hour: new Date(r.h).toISOString(), receipts: Number(r.n) })),
    latestRoots: roots.rows.map((r) => ({ hour: new Date(r.hour).toISOString(), root: r.root, receipts: r.count, tx: r.chain_tx })),
    token: cfg.tokenLaunched
      ? {
          symbol: cfg.TOKEN_SYMBOL,
          address: cfg.TOKEN_ADDRESS,
          payments: cfg.tsraDepositsEnabled ? "live" : "price_source_not_configured",
          burns: tsra ? await tsra.burns() : null,
          perks: cfg.perkTiers.length > 0,
        }
      : { symbol: cfg.TOKEN_SYMBOL, launched: false },
    generatedAt: new Date().toISOString(),
  };
}
