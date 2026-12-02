// $TSRA: price source, burn accounting and holder perks.
//
// Price. $TSRA has no oracle, so we read a DEX pool onchain and never guess:
//  - univ4 (default; $TSRA trades in a Uniswap v4 pool on Elysium, native HYPE / TSRA): StateView.getSlot0 +
//    getLiquidity for the pool id. StateView on Elysium: 0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE
//    (https://github.com/Uniswap/sdks/blob/main/sdks/sdk-core/src/addresses.ts, ELYSIUM_ADDRESSES.v4StateView).
//  - univ3: pool.slot0 / liquidity / token0.   - univ2: pool.getReserves / token0.
// The quote side (HYPE or USDC) is priced in USD: HYPE with the Hyperliquid mid, USDC at 1.
// A job samples the spot price once a minute. The price credited for a deposit is
// min(spot, TWAP over TSRA_TWAP_MINUTES) x (1 - TSRA_PRICE_HAIRCUT), and a deposit is refused when the pool's
// in-range liquidity is below TSRA_MIN_POOL_USD or there are too few recent samples.
//
// Burns. Credits bought with $TSRA are tracked as lots and spent first (FIFO). Every hour the credits a user
// consumed since the last run are attributed to their open lots, and the $TSRA behind them is queued in a burn
// batch. The server holds no keys: an admin sends the tokens from the treasury to BURN_ADDRESS and submits the
// transaction hash, which the server verifies onchain before marking the batches burned.
//
// Perks. PERK_TIERS maps $TSRA held (balanceOf, cached) to a discount and free daily image outputs.
import { parseAbi, getAddress, parseEventLogs, erc20Abi, parseAbiItem } from "viem";
import { err, AppError, MICRO, big, fmtCredits } from "../lib/util.js";

const V4_ABI = parseAbi([
  "function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)",
  "function getLiquidity(bytes32 poolId) view returns (uint128)",
]);
const V3_ABI = parseAbi([
  "function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, uint8, bool)",
  "function liquidity() view returns (uint128)",
  "function token0() view returns (address)",
]);
const V2_ABI = parseAbi(["function getReserves() view returns (uint112, uint112, uint32)", "function token0() view returns (address)"]);
const TRANSFER = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const Q96 = 2 ** 96;
const ZERO = "0x0000000000000000000000000000000000000000";

/** Human price of token1 in token0 from sqrtPriceX96, and the in-range virtual reserves (raw units). */
export function fromSqrtPrice(sqrtPriceX96, liquidity, dec0, dec1) {
  const s = Number(sqrtPriceX96) / Q96;
  const L = Number(liquidity);
  return { p1per0: s * s * 10 ** (dec0 - dec1), amount0: s > 0 ? L / s / 10 ** dec0 : 0, amount1: (L * s) / 10 ** dec1 };
}

export function tsraService({ db, cfg, chainClient, deposits, log = () => {} }) {
  const dec = cfg.TOKEN_DECIMALS;
  const quoteDec = cfg.TSRA_PRICE_QUOTE === "usdc" ? cfg.USDC_DECIMALS : 18;
  const unit = 10n ** BigInt(dec);

  async function quoteUsd() {
    if (cfg.TSRA_PRICE_QUOTE === "usdc") return 1;
    return deposits.hypePrice();
  }

  /** Read the pool now: { priceUsd, liquidityUsd }. Throws 503 when anything is missing. */
  async function readPool() {
    if (!cfg.tsraPriceConfigured) throw new AppError(503, "price_source_not_configured", "Paying with $TSRA is not switched on: the price source is not configured (TSRA_PRICE_POOL).");
    if (!chainClient) throw new AppError(503, "price_source_not_configured", "No chain RPC configured.");
    const token = getAddress(cfg.TOKEN_ADDRESS);
    const qUsd = await quoteUsd();
    let quotePerTsra, liqQuote;
    try {
      if (cfg.TSRA_PRICE_KIND === "univ4") {
        const id = cfg.TSRA_PRICE_POOL;
        const [slot0, L] = await Promise.all([
          chainClient.readContract({ address: cfg.TSRA_V4_STATE_VIEW, abi: V4_ABI, functionName: "getSlot0", args: [id] }),
          chainClient.readContract({ address: cfg.TSRA_V4_STATE_VIEW, abi: V4_ABI, functionName: "getLiquidity", args: [id] }),
        ]);
        // currency0 is the lower address. The HYPE side of the Elysium pool is native (address 0), so TSRA is currency1.
        const quoteCurrency = cfg.TSRA_PRICE_QUOTE === "usdc" ? cfg.USDC_ADDRESS : ZERO;
        const tsraIs1 = BigInt(quoteCurrency) < BigInt(token);
        const r = tsraIs1 ? fromSqrtPrice(slot0[0], L, quoteDec, dec) : fromSqrtPrice(slot0[0], L, dec, quoteDec);
        quotePerTsra = tsraIs1 ? 1 / r.p1per0 : r.p1per0;
        liqQuote = tsraIs1 ? r.amount0 + r.amount1 * quotePerTsra : r.amount1 + r.amount0 * quotePerTsra;
      } else if (cfg.TSRA_PRICE_KIND === "univ3") {
        const pool = cfg.TSRA_PRICE_POOL;
        const [slot0, L, t0] = await Promise.all([
          chainClient.readContract({ address: pool, abi: V3_ABI, functionName: "slot0" }),
          chainClient.readContract({ address: pool, abi: V3_ABI, functionName: "liquidity" }),
          chainClient.readContract({ address: pool, abi: V3_ABI, functionName: "token0" }),
        ]);
        const tsraIs0 = getAddress(t0) === token;
        const r = tsraIs0 ? fromSqrtPrice(slot0[0], L, dec, quoteDec) : fromSqrtPrice(slot0[0], L, quoteDec, dec);
        quotePerTsra = tsraIs0 ? r.p1per0 : 1 / r.p1per0;
        liqQuote = tsraIs0 ? r.amount1 + r.amount0 * quotePerTsra : r.amount0 + r.amount1 * quotePerTsra;
      } else {
        const pool = cfg.TSRA_PRICE_POOL;
        const [res, t0] = await Promise.all([
          chainClient.readContract({ address: pool, abi: V2_ABI, functionName: "getReserves" }),
          chainClient.readContract({ address: pool, abi: V2_ABI, functionName: "token0" }),
        ]);
        const tsraIs0 = getAddress(t0) === token;
        const rT = Number(tsraIs0 ? res[0] : res[1]) / 10 ** dec, rQ = Number(tsraIs0 ? res[1] : res[0]) / 10 ** quoteDec;
        quotePerTsra = rT > 0 ? rQ / rT : 0;
        liqQuote = 2 * rQ;
      }
    } catch (e) {
      if (e instanceof AppError) throw e;
      throw new AppError(503, "price_unavailable", "The $TSRA price could not be read from the pool right now. Retry in a minute.");
    }
    const priceUsd = quotePerTsra * qUsd;
    const liquidityUsd = liqQuote * qUsd;
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) throw new AppError(503, "price_unavailable", "The $TSRA pool returned no usable price.");
    return { priceUsd, liquidityUsd };
  }

  /** Price job: store one sample. */
  async function sample() {
    const r = await readPool();
    await db.query("INSERT INTO tsra_price_samples(pool, price_usd, liquidity_usd) VALUES ($1,$2,$3)", [cfg.TSRA_PRICE_POOL, r.priceUsd.toFixed(18), r.liquidityUsd.toFixed(2)]);
    await db.query("DELETE FROM tsra_price_samples WHERE created_at < now() - interval '2 days'");
    return r;
  }

  /** The price a deposit is credited at, with the guards. */
  async function quote() {
    const spot = await readPool();
    const { rows } = await db.query(
      `SELECT COUNT(*) AS n, AVG(price_usd) AS avg FROM tsra_price_samples WHERE pool=$1 AND created_at > now() - ($2 || ' minutes')::interval`,
      [cfg.TSRA_PRICE_POOL, String(cfg.TSRA_TWAP_MINUTES)],
    );
    const samples = Number(rows[0].n), twap = rows[0].avg === null ? null : Number(rows[0].avg);
    const base = { spotUsd: spot.priceUsd, twapUsd: twap, samples, minSamples: cfg.TSRA_TWAP_MIN_SAMPLES, twapMinutes: cfg.TSRA_TWAP_MINUTES, liquidityUsd: +spot.liquidityUsd.toFixed(2), minLiquidityUsd: cfg.TSRA_MIN_POOL_USD, haircut: cfg.TSRA_PRICE_HAIRCUT };
    if (spot.liquidityUsd < cfg.TSRA_MIN_POOL_USD)
      throw new AppError(503, "price_unsafe", `The $TSRA pool holds about $${spot.liquidityUsd.toFixed(0)} of liquidity, below the $${cfg.TSRA_MIN_POOL_USD} minimum. Token payments are paused.`, base);
    if (samples < cfg.TSRA_TWAP_MIN_SAMPLES || twap === null)
      throw new AppError(503, "price_warming_up", `Collecting price samples for the ${cfg.TSRA_TWAP_MINUTES}-minute average (${samples}/${cfg.TSRA_TWAP_MIN_SAMPLES}). Retry in a few minutes.`, base);
    const used = Math.min(spot.priceUsd, twap) * (1 - cfg.TSRA_PRICE_HAIRCUT);
    return { ...base, priceUsd: used };
  }

  /** raw token units at priceUsd -> { usdMicro, credits } (truncated). */
  function creditsFor(raw, priceUsd) {
    const priceE18 = BigInt(Math.floor(priceUsd * 1e18)); // USD per token, 18 decimals
    const usdMicro = (raw * priceE18) / unit / 10n ** 12n;
    const creditPriceMicro = BigInt(Math.round(cfg.CREDIT_PRICE_USDC * 1e6));
    return { usdMicro, credits: (usdMicro * MICRO) / creditPriceMicro };
  }

  /** Credits a user has spent in total (entries into system:revenue on their transactions). */
  async function consumedTotal(q, uid) {
    const { rows } = await q.query(
      `SELECT COALESCE(SUM(e.amount),0) AS s FROM ledger_entries e JOIN ledger_txns t ON t.id=e.txn_id WHERE t.user_id=$1 AND e.account='system:revenue'`,
      [uid],
    );
    return big(rows[0].s);
  }

  /** Called inside the deposit transaction. */
  async function addLot(q, { uid, depositId, credits, raw }) {
    await q.query("INSERT INTO tsra_lots(user_id, deposit_id, credits_total, credits_left, tsra_raw) VALUES ($1,$2,$3,$3,$4)", [uid, depositId, credits.toString(), raw.toString()]);
    const seen = await consumedTotal(q, uid);
    await q.query("INSERT INTO tsra_burn_state(user_id, consumed_seen) VALUES ($1,$2) ON CONFLICT (user_id) DO NOTHING", [uid, seen.toString()]);
  }

  /** Hourly: attribute new consumption to lots (FIFO) and queue a burn batch. */
  async function attribute() {
    const users = await db.query("SELECT user_id FROM tsra_burn_state");
    for (const { user_id: uid } of users.rows) {
      await db.tx(async (q) => {
        const st = await q.query("SELECT consumed_seen FROM tsra_burn_state WHERE user_id=$1 FOR UPDATE", [uid]);
        const now = await consumedTotal(q, uid);
        let delta = now - big(st.rows[0].consumed_seen);
        if (delta <= 0n) return;
        const lots = await q.query("SELECT * FROM tsra_lots WHERE user_id=$1 AND credits_left > 0 ORDER BY id FOR UPDATE", [uid]);
        for (const lot of lots.rows) {
          if (delta <= 0n) break;
          const left = big(lot.credits_left), take = delta < left ? delta : left;
          const tsra = (big(lot.tsra_raw) * take) / big(lot.credits_total);
          await q.query("UPDATE tsra_lots SET credits_left = credits_left - $2 WHERE id=$1", [lot.id, take.toString()]);
          await q.query("INSERT INTO tsra_consumption(lot_id, credits, tsra_raw) VALUES ($1,$2,$3)", [lot.id, take.toString(), tsra.toString()]);
          delta -= take;
        }
        await q.query("UPDATE tsra_burn_state SET consumed_seen=$2 WHERE user_id=$1", [uid, now.toString()]);
      });
    }
    return db.tx(async (q) => {
      const { rows } = await q.query("SELECT COALESCE(SUM(tsra_raw),0) AS t, COALESCE(SUM(credits),0) AS c, COUNT(*) AS n FROM tsra_consumption WHERE batch_id IS NULL");
      if (Number(rows[0].n) === 0 || big(rows[0].t) === 0n) return null;
      const b = await q.query("INSERT INTO tsra_burn_batches(tsra_raw, credits) VALUES ($1,$2) RETURNING id", [rows[0].t, rows[0].c]);
      await q.query("UPDATE tsra_consumption SET batch_id=$1 WHERE batch_id IS NULL", [b.rows[0].id]);
      log(`tsra burn batch ${b.rows[0].id}: ${rows[0].t} raw`);
      return { id: String(b.rows[0].id), tsraRaw: rows[0].t };
    });
  }

  const fmtToken = (raw) => {
    const r = big(raw), whole = r / unit, frac = (r % unit).toString().padStart(dec, "0").slice(0, 6).replace(/0+$/, "");
    return frac ? `${whole}.${frac}` : `${whole}`;
  };

  /** Admin: verify a burn transaction (treasury -> BURN_ADDRESS) and mark every pending batch it covers. */
  async function confirmBurn(txHash) {
    if (!cfg.tokenLaunched || !chainClient || !cfg.TREASURY_ADDRESS) throw err.badRequest("Token, chain or treasury not configured.");
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw err.badRequest("txHash must be a 0x-prefixed 32-byte hash.");
    const used = await db.query("SELECT 1 FROM tsra_burn_batches WHERE lower(burn_tx)=lower($1) LIMIT 1", [txHash]);
    if (used.rows.length) throw err.conflict("This burn transaction was already recorded.");
    let receipt;
    try {
      receipt = await chainClient.getTransactionReceipt({ hash: txHash });
    } catch {
      throw err.notFound("Transaction not found on this chain yet. Wait a few seconds and retry.");
    }
    if (receipt.status !== "success") throw err.badRequest("Transaction failed onchain.");
    const head = await chainClient.getBlockNumber();
    const confs = Number(head - receipt.blockNumber) + 1;
    if (confs < cfg.MIN_CONFIRMATIONS) throw new AppError(409, "not_confirmed", `Waiting for confirmations (${confs}/${cfg.MIN_CONFIRMATIONS}).`);
    const token = getAddress(cfg.TOKEN_ADDRESS), treasury = getAddress(cfg.TREASURY_ADDRESS), dead = getAddress(cfg.BURN_ADDRESS);
    const logs = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs.filter((l) => getAddress(l.address) === token) });
    const burned = logs.filter((l) => getAddress(l.args.from) === treasury && getAddress(l.args.to) === dead).reduce((s, l) => s + l.args.value, 0n);
    if (burned === 0n) throw err.badRequest("No $TSRA transfer from the treasury to the burn address in this transaction.");
    // Same lock as the hourly batching job, so batches cannot change (or the tx be recorded twice) meanwhile.
    const res = await db.withLock(70_006, () => db.tx(async (q) => {
      const again = await q.query("SELECT 1 FROM tsra_burn_batches WHERE lower(burn_tx)=lower($1) LIMIT 1", [txHash]);
      if (again.rows.length) throw err.conflict("This burn transaction was already recorded.");
      const pend = await q.query("SELECT id, tsra_raw FROM tsra_burn_batches WHERE status='pending' ORDER BY id FOR UPDATE");
      let left = burned;
      const covered = [];
      for (const b of pend.rows) {
        if (big(b.tsra_raw) > left) break;
        left -= big(b.tsra_raw);
        covered.push(b.id);
      }
      if (!covered.length && pend.rows.length) throw err.badRequest(`This transaction burns ${fmtToken(burned)} $${cfg.TOKEN_SYMBOL}, less than the oldest pending batch (${fmtToken(pend.rows[0].tsra_raw)}).`);
      for (const id of covered) await q.query("UPDATE tsra_burn_batches SET status='burned', burn_tx=$2, burned_raw=$3, burned_at=now() WHERE id=$1", [id, txHash.toLowerCase(), burned.toString()]);
      if (!covered.length) {
        // Nothing pending: still record the burn so it shows publicly.
        await q.query("INSERT INTO tsra_burn_batches(status, tsra_raw, credits, burn_tx, burned_raw, burned_at) VALUES ('burned', 0, 0, $1, $2, now())", [txHash.toLowerCase(), burned.toString()]);
      }
      return { txHash: txHash.toLowerCase(), burned: fmtToken(burned), batches: covered.map(String) };
    }));
    if (!res) throw err.conflict("The burn job is running. Retry in a few seconds.");
    onchainCache = null;
    return res;
  }

  let onchainCache = null;
  /** Sum of $TSRA sent from the treasury to the burn address, read from chain logs (cached 5 minutes). */
  async function onchainBurned() {
    if (!chainClient || !cfg.TREASURY_ADDRESS || !cfg.tokenLaunched) return null;
    if (onchainCache && Date.now() - onchainCache.at < 300_000) return onchainCache.v;
    try {
      const logs = await chainClient.getLogs({ address: cfg.TOKEN_ADDRESS, event: TRANSFER, args: { from: cfg.TREASURY_ADDRESS, to: cfg.BURN_ADDRESS }, fromBlock: BigInt(cfg.TSRA_START_BLOCK), toBlock: "latest" });
      const v = { raw: logs.reduce((s, l) => s + l.args.value, 0n), count: logs.length };
      onchainCache = { at: Date.now(), v };
      return v;
    } catch (e) {
      log(`tsra onchain burns: ${e.message}`);
      return onchainCache ? onchainCache.v : null;
    }
  }

  async function burns() {
    const pend = await db.query("SELECT COALESCE(SUM(tsra_raw),0) AS t, COUNT(*) AS n FROM tsra_burn_batches WHERE status='pending'");
    const done = await db.query("SELECT burn_tx, MAX(burned_raw) AS raw, MAX(burned_at) AS at FROM tsra_burn_batches WHERE status='burned' GROUP BY burn_tx ORDER BY MAX(burned_at) DESC LIMIT 100");
    const total = done.rows.reduce((s, r) => s + big(r.raw), 0n);
    const oc = await onchainBurned();
    const exp = cfg.CHAIN_EXPLORER_URL.replace(/\/$/, "");
    return {
      symbol: cfg.TOKEN_SYMBOL,
      burnAddress: cfg.BURN_ADDRESS,
      pending: fmtToken(pend.rows[0].t),
      pendingRaw: String(pend.rows[0].t),
      pendingBatches: Number(pend.rows[0].n),
      burned: fmtToken(total),
      burnedRaw: total.toString(),
      onchainFromTreasury: oc ? { burned: fmtToken(oc.raw), raw: oc.raw.toString(), transfers: oc.count } : null,
      burns: done.rows.map((r) => ({ txHash: r.burn_tx, amount: fmtToken(r.raw), at: new Date(r.at).toISOString(), explorer: `${exp}/tx/${r.burn_tx}` })),
    };
  }

  async function adminBurns() {
    const b = await db.query("SELECT id, status, tsra_raw, credits, burn_tx, created_at, burned_at FROM tsra_burn_batches ORDER BY id DESC LIMIT 100");
    return {
      ...(await burns()),
      treasury: cfg.TREASURY_ADDRESS || null,
      token: cfg.TOKEN_ADDRESS || null,
      decimals: dec,
      batches: b.rows.map((r) => ({ id: String(r.id), status: r.status, tsra: fmtToken(r.tsra_raw), tsraRaw: String(r.tsra_raw), credits: fmtCredits(r.credits), burnTx: r.burn_tx, createdAt: new Date(r.created_at).toISOString(), burnedAt: r.burned_at ? new Date(r.burned_at).toISOString() : null })),
    };
  }

  // ---------- perks ----------
  const balCache = new Map();
  async function balanceOf(address) {
    const k = String(address).toLowerCase();
    const c = balCache.get(k);
    if (c && Date.now() - c.at < cfg.PERK_BALANCE_CACHE_SEC * 1000) return c.raw;
    const raw = await chainClient.readContract({ address: cfg.TOKEN_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [getAddress(address)] });
    balCache.set(k, { at: Date.now(), raw: BigInt(raw) });
    return BigInt(raw);
  }
  const minRaw = (t) => {
    const [w, f = ""] = String(t.min).split(".");
    return BigInt(w) * unit + BigInt((f + "0".repeat(dec)).slice(0, dec) || "0");
  };
  const today = () => new Date().toISOString().slice(0, 10);

  /** Perks for a user: { balance, tier, discountPct, freeImagesPerDay, freeImagesLeft } (never throws). */
  async function perksFor(uid) {
    const none = { enabled: cfg.perkTiers.length > 0, balance: null, tier: null, discountPct: 0, freeImagesPerDay: 0, freeImagesLeft: 0 };
    if (!cfg.tokenLaunched || !cfg.perkTiers.length || !chainClient) return none;
    try {
      const u = await db.query("SELECT address FROM users WHERE id=$1", [uid]);
      if (!u.rows[0]) return none;
      const raw = await balanceOf(u.rows[0].address);
      let tier = null;
      for (const t of cfg.perkTiers) if (raw >= minRaw(t)) tier = t;
      const balance = fmtToken(raw);
      if (!tier) return { ...none, balance };
      const used = await db.query("SELECT free_images FROM perk_usage WHERE user_id=$1 AND day=$2", [uid, today()]);
      const usedN = used.rows[0] ? Number(used.rows[0].free_images) : 0;
      return { enabled: true, balance, tier: tier.name, tierMin: tier.min, discountPct: tier.discountPct, freeImagesPerDay: tier.freeImagesPerDay, freeImagesLeft: Math.max(0, tier.freeImagesPerDay - usedN) };
    } catch (e) {
      log(`perks for ${uid}: ${e.message}`);
      return { ...none, error: "balance_unavailable" };
    }
  }
  /** Inside a transaction: take one free image if the user still has one today. */
  async function takeFreeImage(q, uid, perDay) {
    await q.query("INSERT INTO perk_usage(user_id, day, free_images) VALUES ($1,$2,0) ON CONFLICT (user_id, day) DO NOTHING", [uid, today()]);
    const r = await q.query("UPDATE perk_usage SET free_images = free_images + 1 WHERE user_id=$1 AND day=$2 AND free_images < $3 RETURNING free_images", [uid, today(), perDay]);
    return r.rows.length > 0;
  }
  async function giveBackFreeImage(q, uid, day) {
    await q.query("UPDATE perk_usage SET free_images = GREATEST(free_images - 1, 0) WHERE user_id=$1 AND day=$2", [uid, day]);
  }
  /** Apply a discount (percent, already capped) to a micro-credit amount. */
  const discounted = (amount, pct) => (pct > 0 ? (amount * BigInt(100 - pct)) / 100n : amount);

  const clearBalanceCache = () => balCache.clear();

  return { clearBalanceCache, readPool, sample, quote, creditsFor, addLot, attribute, confirmBurn, burns, adminBurns, onchainBurned, perksFor, takeFreeImage, giveBackFreeImage, discounted, fmtToken, balanceOf, consumedTotal };
}
