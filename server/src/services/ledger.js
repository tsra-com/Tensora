// Double-entry credits ledger.
// Accounts: user:<id> (spendable), hold:<id> (reserved for running work),
// system:deposits (source of purchased credits), system:revenue, system:payouts, system:x402.
import { big, err } from "../lib/util.js";

export const acct = {
  user: (uid) => `user:${uid}`,
  hold: (uid) => `hold:${uid}`,
  deposits: "system:deposits",
  revenue: "system:revenue",
  payouts: "system:payouts",
  x402: "system:x402",
  adjust: "system:adjustments",
};

/**
 * Post a balanced transaction. Idempotent on `key`: posting the same key twice returns the first txn.
 * Must run inside db.tx (q is the transaction handle).
 * @param {import('../db.js').Queryable} q
 * @param {{ key: string, kind: string, userId?: any, apiKeyId?: any, meta?: object, entries: { account: string, amount: bigint }[] }} t
 */
export async function post(q, t) {
  const entries = t.entries.filter((e) => e.amount !== 0n);
  const sum = entries.reduce((s, e) => s + e.amount, 0n);
  if (sum !== 0n) throw new Error(`Unbalanced ledger txn ${t.kind}: ${sum}`);
  const ins = await q.query(
    `INSERT INTO ledger_txns(idempotency_key, kind, user_id, api_key_id, meta) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (idempotency_key) DO NOTHING RETURNING id`,
    [t.key, t.kind, t.userId ?? null, t.apiKeyId ?? null, JSON.stringify(t.meta ?? {})],
  );
  if (!ins.rows.length) {
    const ex = await q.query("SELECT id FROM ledger_txns WHERE idempotency_key=$1", [t.key]);
    return { id: ex.rows[0].id, duplicate: true };
  }
  const txnId = ins.rows[0].id;
  // Lock in a stable order to avoid deadlocks between concurrent transactions.
  for (const e of [...entries].sort((a, b) => (a.account < b.account ? -1 : 1))) {
    await q.query("INSERT INTO ledger_entries(txn_id, account, amount) VALUES ($1,$2,$3)", [txnId, e.account, e.amount.toString()]);
    try {
      // Note: an INSERT .. ON CONFLICT with a negative value would trip the CHECK before the conflict
      // is resolved, so create the row at zero first and then apply the delta.
      await q.query("INSERT INTO balances(account, amount) VALUES ($1, 0) ON CONFLICT (account) DO NOTHING", [e.account]);
      await q.query("UPDATE balances SET amount = amount + $2 WHERE account = $1", [e.account, e.amount.toString()]);
    } catch (e2) {
      if (/non_negative_user|check constraint/i.test(String(e2.message))) throw err.badRequest("Balance would go negative.", { account: e.account });
      throw e2;
    }
  }
  return { id: txnId, duplicate: false };
}

export async function balanceOf(q, account) {
  const { rows } = await q.query("SELECT amount FROM balances WHERE account=$1", [account]);
  return rows.length ? big(rows[0].amount) : 0n;
}

/** Lock a user's spendable balance row for the rest of the transaction and return it. */
export async function lockBalance(q, uid) {
  await q.query("INSERT INTO balances(account, amount) VALUES ($1, 0) ON CONFLICT DO NOTHING", [acct.user(uid)]);
  const { rows } = await q.query("SELECT amount FROM balances WHERE account=$1 FOR UPDATE", [acct.user(uid)]);
  return big(rows[0].amount);
}

/** Check agent (API key) budgets before spending `amount` micro-credits. */
export async function checkKeyBudget(q, apiKeyId, amount) {
  if (!apiKeyId) return;
  const { rows } = await q.query("SELECT killed, daily_cap, total_cap, revoked_at FROM api_keys WHERE id=$1", [apiKeyId]);
  const k = rows[0];
  if (!k || k.revoked_at) throw err.unauthorized("This API key was revoked.");
  if (k.killed) throw err.forbidden("This agent's kill switch is on.");
  if (k.daily_cap === null && k.total_cap === null) return;
  const spent = async (since) => {
    const r = await q.query(
      `SELECT COALESCE(SUM(-e.amount),0) AS s FROM ledger_entries e JOIN ledger_txns t ON t.id=e.txn_id
       WHERE t.api_key_id=$1 AND e.account LIKE 'user:%' AND e.amount < 0 AND t.kind IN ('reserve','meter','charge') ${since ? "AND t.created_at >= $2" : ""}`,
      since ? [apiKeyId, since] : [apiKeyId],
    );
    // released holds come back as positive entries on user:%; subtract them
    const back = await q.query(
      `SELECT COALESCE(SUM(e.amount),0) AS s FROM ledger_entries e JOIN ledger_txns t ON t.id=e.txn_id
       WHERE t.api_key_id=$1 AND e.account LIKE 'user:%' AND e.amount > 0 AND t.kind IN ('release','settle') ${since ? "AND t.created_at >= $2" : ""}`,
      since ? [apiKeyId, since] : [apiKeyId],
    );
    return big(r.rows[0].s) - big(back.rows[0].s);
  };
  if (k.total_cap !== null && (await spent(null)) + amount > big(k.total_cap)) throw err.forbidden("This agent reached its total budget.");
  if (k.daily_cap !== null) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    if ((await spent(day.toISOString())) + amount > big(k.daily_cap)) throw err.forbidden("This agent reached its daily budget.");
  }
}

/** Move `amount` from user spendable into hold. Throws 402 if not enough. */
export async function reserve(q, { uid, amount, key, apiKeyId, meta }) {
  const bal = await lockBalance(q, uid);
  if (bal < amount) throw err.insufficient(amount, bal);
  await checkKeyBudget(q, apiKeyId, amount);
  return post(q, { key, kind: "reserve", userId: uid, apiKeyId, meta, entries: [{ account: acct.user(uid), amount: -amount }, { account: acct.hold(uid), amount }] });
}
/** Turn a hold into revenue (charge `charge`, release the remainder). */
export async function settle(q, { uid, held, charge, key, apiKeyId, meta }) {
  const c = charge > held ? held : charge;
  return post(q, {
    key, kind: "settle", userId: uid, apiKeyId, meta,
    entries: [{ account: acct.hold(uid), amount: -held }, { account: acct.revenue, amount: c }, { account: acct.user(uid), amount: held - c }],
  });
}
/** Return a full hold to the user. */
export async function release(q, { uid, held, key, apiKeyId, meta }) {
  return post(q, { key, kind: "release", userId: uid, apiKeyId, meta, entries: [{ account: acct.hold(uid), amount: -held }, { account: acct.user(uid), amount: held }] });
}
/** Direct charge from spendable balance (metering). Charges at most the available balance; returns charged amount. */
export async function charge(q, { uid, amount, key, apiKeyId, meta, kind = "meter" }) {
  const bal = await lockBalance(q, uid);
  const c = amount > bal ? bal : amount;
  if (c > 0n) await post(q, { key, kind, userId: uid, apiKeyId, meta, entries: [{ account: acct.user(uid), amount: -c }, { account: acct.revenue, amount: c }] });
  return { charged: c, remaining: bal - c };
}
