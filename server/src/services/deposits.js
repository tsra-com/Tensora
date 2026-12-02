// Deposits: the user sends USDC or native HYPE to TREASURY_ADDRESS on CHAIN_ID, then submits the tx hash.
// USDC: we verify the receipt onchain (success, confirmations, a USDC Transfer log from the user's own
// wallet to the treasury, not used before). Credits = amount / CREDIT_PRICE_USDC.
// HYPE (the native gas token on Elysium, https://elysium.kinetiq.xyz/docs/connecting-to-elysium): we verify the
// transaction itself (from = user, to = treasury, value > 0, success, confirmations, not used before) and price it
// with Hyperliquid's public info API: POST {HYPERLIQUID_INFO_URL} {"type":"allMids"} -> { "HYPE": "<mid>" , ... }
// (https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint). We apply HYPE_PRICE_HAIRCUT
// and store the price used on the deposit row. If the price cannot be fetched the claim is refused (retry later).
// Only direct transfers are recognised: HYPE sent through a contract call (internal transfer) is not detected.
import { parseEventLogs, erc20Abi, getAddress } from "viem";
import { err, MICRO, fmtCredits, AppError, big } from "../lib/util.js";
import * as L from "./ledger.js";
import { createReceipt } from "./receipts.js";

export function depositsService({ db, cfg, chainClient, fetch: fetchImpl = fetch }) {
  const self = {};
  function info() {
    return {
      enabled: cfg.depositsEnabled,
      chainId: cfg.CHAIN_ID,
      chainName: cfg.CHAIN_NAME,
      explorer: cfg.CHAIN_EXPLORER_URL,
      asset: cfg.USDC_ADDRESS || null,
      decimals: cfg.USDC_DECIMALS,
      treasury: cfg.TREASURY_ADDRESS || null,
      creditPriceUsdc: cfg.CREDIT_PRICE_USDC,
      minUsdc: cfg.MIN_DEPOSIT_USDC,
      maxUsdc: cfg.MAX_DEPOSIT_USDC,
      minConfirmations: cfg.MIN_CONFIRMATIONS,
      payWithToken: !cfg.tokenLaunched ? "token_not_launched" : cfg.tsraDepositsEnabled ? "live" : "price_source_not_configured",
      assets: {
        usdc: { enabled: cfg.depositsEnabled, address: cfg.USDC_ADDRESS || null, decimals: cfg.USDC_DECIMALS },
        hype: { enabled: cfg.hypeDepositsEnabled, native: true, decimals: 18, haircut: cfg.HYPE_PRICE_HAIRCUT, priceSource: "Hyperliquid info API (allMids)" },
        tsra: {
          enabled: cfg.tsraDepositsEnabled,
          status: !cfg.tokenLaunched ? "token_not_launched" : cfg.tsraDepositsEnabled ? "live" : "price_source_not_configured",
          address: cfg.TOKEN_ADDRESS || null,
          symbol: cfg.TOKEN_SYMBOL,
          decimals: cfg.TOKEN_DECIMALS,
          haircut: cfg.TSRA_PRICE_HAIRCUT,
          twapMinutes: cfg.TSRA_TWAP_MINUTES,
          minPoolUsd: cfg.TSRA_MIN_POOL_USD,
          priceSource: cfg.tsraPriceConfigured ? { kind: cfg.TSRA_PRICE_KIND, pool: cfg.TSRA_PRICE_POOL, quote: cfg.TSRA_PRICE_QUOTE } : null,
        },
        khype: { enabled: false, status: "coming_soon" },
        ubtc: { enabled: false, status: "coming_soon" },
      },
    };
  }

  /** usdc raw units -> micro-credits, truncated (never rounded up). */
  const creditsFor = (raw) => {
    const usdcMicro = (raw * MICRO) / 10n ** BigInt(cfg.USDC_DECIMALS); // USDC in micro units
    const priceMicro = BigInt(Math.round(cfg.CREDIT_PRICE_USDC * 1e6));
    return (usdcMicro * MICRO) / priceMicro;
  };

  async function claimUsdc(uid, userAddress, txHash) {
    if (!cfg.depositsEnabled || !chainClient) throw new AppError(503, "deposits_not_configured", "Deposits are not configured yet (CHAIN_RPC_URL, USDC_ADDRESS, TREASURY_ADDRESS).");
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw err.badRequest("txHash must be a 0x-prefixed 32-byte hash.");
    const dup = await db.query("SELECT id, credits FROM deposits WHERE chain_id=$1 AND lower(tx_hash)=lower($2)", [cfg.CHAIN_ID, txHash]);
    if (dup.rows.length) throw err.conflict("This transaction was already credited.");

    let receipt;
    try {
      receipt = await chainClient.getTransactionReceipt({ hash: txHash });
    } catch {
      throw err.notFound("Transaction not found on this chain yet. Wait a few seconds and retry.");
    }
    if (receipt.status !== "success") throw err.badRequest("Transaction failed onchain.");
    const head = await chainClient.getBlockNumber();
    const confs = Number(head - receipt.blockNumber) + 1;
    if (confs < cfg.MIN_CONFIRMATIONS) throw new AppError(409, "not_confirmed", `Waiting for confirmations (${confs}/${cfg.MIN_CONFIRMATIONS}).`, { confirmations: confs });

    const usdc = getAddress(cfg.USDC_ADDRESS);
    const treasury = getAddress(cfg.TREASURY_ADDRESS);
    const from = getAddress(userAddress);
    const logs = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs.filter((l) => getAddress(l.address) === usdc) });
    const match = logs.find((l) => getAddress(l.args.from) === from && getAddress(l.args.to) === treasury);
    if (!match) throw err.badRequest("No USDC transfer from your wallet to the treasury in this transaction.");
    const raw = match.args.value;
    const usdcAmount = Number(raw) / 10 ** cfg.USDC_DECIMALS;
    if (usdcAmount < cfg.MIN_DEPOSIT_USDC) throw err.badRequest(`Minimum deposit is ${cfg.MIN_DEPOSIT_USDC} USDC.`);
    if (usdcAmount > cfg.MAX_DEPOSIT_USDC) throw err.badRequest(`Maximum deposit is ${cfg.MAX_DEPOSIT_USDC} USDC. Contact support for larger amounts.`);
    const credits = creditsFor(raw);

    return db.tx(async (q) => {
      const ins = await q.query(
        `INSERT INTO deposits(user_id, chain_id, tx_hash, log_index, asset, amount_raw, credits, block_number, kind, usd_value)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'usdc',$9) ON CONFLICT DO NOTHING RETURNING id`,
        [uid, cfg.CHAIN_ID, txHash.toLowerCase(), match.logIndex, usdc.toLowerCase(), raw.toString(), credits.toString(), receipt.blockNumber.toString(), usdcAmount.toFixed(6)],
      );
      if (!ins.rows.length) throw err.conflict("This transaction was already credited.");
      await L.post(q, {
        key: `deposit:${cfg.CHAIN_ID}:${txHash.toLowerCase()}:${match.logIndex}`,
        kind: "deposit",
        userId: uid,
        meta: { txHash, usdc: String(usdcAmount) },
        entries: [{ account: L.acct.deposits, amount: -credits }, { account: L.acct.user(uid), amount: credits }],
      });
      const rc = await createReceipt(q, { userId: uid, kind: "deposit", body: { chainId: cfg.CHAIN_ID, txHash: txHash.toLowerCase(), usdc: String(usdcAmount), credits: fmtCredits(credits), user: String(uid) } });
      return { credited: fmtCredits(credits), asset: "usdc", usdc: usdcAmount, txHash, receipt: rc.id };
    });
  }

  /** Current HYPE/USD mid from Hyperliquid, or throws a 503 (never guesses a price). */
  async function hypePrice() {
    let res, body;
    try {
      res = await fetchImpl(cfg.HYPERLIQUID_INFO_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type: "allMids" }) });
      body = await res.json();
    } catch {
      throw new AppError(503, "price_unavailable", "The HYPE price is unavailable right now. Your HYPE is safe in the treasury; retry the claim in a minute.");
    }
    const p = Number(body?.[cfg.HYPE_PRICE_KEY]);
    if (!res.ok || !Number.isFinite(p) || p <= 0) throw new AppError(503, "price_unavailable", "The HYPE price is unavailable right now. Retry the claim in a minute.");
    return p;
  }

  /** wei (18 decimals) at priceUsd (already after haircut) -> { usdMicro, credits } truncated. */
  const hypeCredits = (wei, priceUsd) => {
    const priceMicro = BigInt(Math.floor(priceUsd * 1e6)); // USD micro per HYPE
    const usdMicro = (wei * priceMicro) / 10n ** 18n;
    const creditPriceMicro = BigInt(Math.round(cfg.CREDIT_PRICE_USDC * 1e6));
    return { usdMicro, credits: (usdMicro * MICRO) / creditPriceMicro };
  };

  async function claimHype(uid, userAddress, txHash) {
    if (!cfg.hypeDepositsEnabled || !chainClient) throw new AppError(503, "deposits_not_configured", "HYPE deposits are not configured yet (CHAIN_RPC_URL, TREASURY_ADDRESS).");
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw err.badRequest("txHash must be a 0x-prefixed 32-byte hash.");
    const dup = await db.query("SELECT id FROM deposits WHERE chain_id=$1 AND lower(tx_hash)=lower($2)", [cfg.CHAIN_ID, txHash]);
    if (dup.rows.length) throw err.conflict("This transaction was already credited.");
    let tx, receipt;
    try {
      [tx, receipt] = await Promise.all([chainClient.getTransaction({ hash: txHash }), chainClient.getTransactionReceipt({ hash: txHash })]);
    } catch {
      throw err.notFound("Transaction not found on this chain yet. Wait a few seconds and retry.");
    }
    if (receipt.status !== "success") throw err.badRequest("Transaction failed onchain.");
    const head = await chainClient.getBlockNumber();
    const confs = Number(head - receipt.blockNumber) + 1;
    if (confs < cfg.MIN_CONFIRMATIONS) throw new AppError(409, "not_confirmed", `Waiting for confirmations (${confs}/${cfg.MIN_CONFIRMATIONS}).`, { confirmations: confs });
    if (!tx.to || getAddress(tx.to) !== getAddress(cfg.TREASURY_ADDRESS)) throw err.badRequest("This transaction does not send HYPE to the treasury.");
    if (getAddress(tx.from) !== getAddress(userAddress)) throw err.badRequest("This transaction was not sent from your signed-in wallet.");
    const wei = BigInt(tx.value);
    if (wei <= 0n) throw err.badRequest("This transaction sends no HYPE.");

    const mid = await hypePrice();
    const price = mid * (1 - cfg.HYPE_PRICE_HAIRCUT);
    const { usdMicro, credits } = hypeCredits(wei, price);
    const usd = Number(usdMicro) / 1e6;
    if (usd < cfg.MIN_DEPOSIT_USDC) throw err.badRequest(`Minimum deposit is worth ${cfg.MIN_DEPOSIT_USDC} USD (this one is worth ${usd.toFixed(2)} USD).`);
    if (usd > cfg.MAX_DEPOSIT_USDC) throw err.badRequest(`Maximum deposit is worth ${cfg.MAX_DEPOSIT_USDC} USD. Contact support for larger amounts.`);
    const hype = Number(wei) / 1e18;

    return db.tx(async (q) => {
      const ins = await q.query(
        `INSERT INTO deposits(user_id, chain_id, tx_hash, log_index, asset, amount_raw, credits, block_number, kind, price_usd, usd_value)
         VALUES ($1,$2,$3,-1,'native',$4,$5,$6,'hype',$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
        [uid, cfg.CHAIN_ID, txHash.toLowerCase(), wei.toString(), credits.toString(), receipt.blockNumber.toString(), price.toFixed(8), usd.toFixed(6)],
      );
      if (!ins.rows.length) throw err.conflict("This transaction was already credited.");
      await L.post(q, {
        key: `deposit:${cfg.CHAIN_ID}:${txHash.toLowerCase()}:native`,
        kind: "deposit",
        userId: uid,
        meta: { txHash, hype: String(hype), priceUsd: price.toFixed(8), usd: usd.toFixed(6) },
        entries: [{ account: L.acct.deposits, amount: -credits }, { account: L.acct.user(uid), amount: credits }],
      });
      const rc = await createReceipt(q, {
        userId: uid,
        kind: "deposit",
        body: { chainId: cfg.CHAIN_ID, txHash: txHash.toLowerCase(), asset: "HYPE", hype: String(hype), priceUsd: price.toFixed(8), usd: usd.toFixed(6), credits: fmtCredits(credits), user: String(uid) },
      });
      return { credited: fmtCredits(credits), asset: "hype", hype, priceUsd: +price.toFixed(8), usd: +usd.toFixed(6), txHash, receipt: rc.id };
    });
  }

  /** $TSRA (ERC-20) to the treasury. Same checks as USDC; priced at min(spot, TWAP) minus the haircut. */
  async function claimTsra(uid, userAddress, txHash) {
    if (!cfg.tokenLaunched) throw new AppError(409, "token_not_launched", "$TSRA is not launched.");
    if (!cfg.tsraPriceConfigured) throw new AppError(503, "price_source_not_configured", "Paying with $TSRA is not switched on: the price source is not configured (TSRA_PRICE_POOL).");
    if (!cfg.tsraDepositsEnabled || !chainClient) throw new AppError(503, "deposits_not_configured", "Token deposits are not configured yet (CHAIN_RPC_URL, TREASURY_ADDRESS).");
    if (!/^0x[0-9a-fA-F]{64}$/.test(txHash)) throw err.badRequest("txHash must be a 0x-prefixed 32-byte hash.");
    const dup = await db.query("SELECT id FROM deposits WHERE chain_id=$1 AND lower(tx_hash)=lower($2)", [cfg.CHAIN_ID, txHash]);
    if (dup.rows.length) throw err.conflict("This transaction was already credited.");
    let receipt;
    try {
      receipt = await chainClient.getTransactionReceipt({ hash: txHash });
    } catch {
      throw err.notFound("Transaction not found on this chain yet. Wait a few seconds and retry.");
    }
    if (receipt.status !== "success") throw err.badRequest("Transaction failed onchain.");
    const head = await chainClient.getBlockNumber();
    const confs = Number(head - receipt.blockNumber) + 1;
    if (confs < cfg.MIN_CONFIRMATIONS) throw new AppError(409, "not_confirmed", `Waiting for confirmations (${confs}/${cfg.MIN_CONFIRMATIONS}).`, { confirmations: confs });
    const token = getAddress(cfg.TOKEN_ADDRESS), treasury = getAddress(cfg.TREASURY_ADDRESS), from = getAddress(userAddress);
    const logs = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs.filter((l) => getAddress(l.address) === token) });
    const match = logs.find((l) => getAddress(l.args.from) === from && getAddress(l.args.to) === treasury);
    if (!match) throw err.badRequest(`No $${cfg.TOKEN_SYMBOL} transfer from your wallet to the treasury in this transaction.`);
    const raw = match.args.value;

    const q0 = await self.tsra.quote(); // throws 503 when the pool is thin or the TWAP is not ready
    const price = q0.priceUsd;
    const { usdMicro, credits } = self.tsra.creditsFor(raw, price);
    const usd = Number(usdMicro) / 1e6;
    if (usd < cfg.MIN_DEPOSIT_USDC) throw err.badRequest(`Minimum deposit is worth ${cfg.MIN_DEPOSIT_USDC} USD (this one is worth ${usd.toFixed(2)} USD).`);
    if (usd > cfg.MAX_DEPOSIT_USDC) throw err.badRequest(`Maximum deposit is worth ${cfg.MAX_DEPOSIT_USDC} USD. Contact support for larger amounts.`);
    const amount = self.tsra.fmtToken(raw);
    const snap = { spotUsd: q0.spotUsd.toPrecision(10), twapUsd: q0.twapUsd.toPrecision(10), haircut: cfg.TSRA_PRICE_HAIRCUT, liquidityUsd: q0.liquidityUsd };

    return db.tx(async (q) => {
      const ins = await q.query(
        `INSERT INTO deposits(user_id, chain_id, tx_hash, log_index, asset, amount_raw, credits, block_number, kind, price_usd, usd_value)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'tsra',$9,$10) ON CONFLICT DO NOTHING RETURNING id`,
        [uid, cfg.CHAIN_ID, txHash.toLowerCase(), match.logIndex, token.toLowerCase(), raw.toString(), credits.toString(), receipt.blockNumber.toString(), price.toFixed(18), usd.toFixed(6)],
      );
      if (!ins.rows.length) throw err.conflict("This transaction was already credited.");
      await L.post(q, {
        key: `deposit:${cfg.CHAIN_ID}:${txHash.toLowerCase()}:${match.logIndex}`,
        kind: "deposit",
        userId: uid,
        meta: { txHash, tsra: amount, priceUsd: price.toPrecision(10), usd: usd.toFixed(6), ...snap },
        entries: [{ account: L.acct.deposits, amount: -credits }, { account: L.acct.user(uid), amount: credits }],
      });
      await self.tsra.addLot(q, { uid, depositId: ins.rows[0].id, credits, raw });
      const rc = await createReceipt(q, {
        userId: uid,
        kind: "deposit",
        body: { chainId: cfg.CHAIN_ID, txHash: txHash.toLowerCase(), asset: cfg.TOKEN_SYMBOL, tsra: amount, priceUsd: price.toPrecision(10), ...snap, usd: usd.toFixed(6), credits: fmtCredits(credits), user: String(uid) },
      });
      return { credited: fmtCredits(credits), asset: "tsra", tsra: amount, priceUsd: +price.toPrecision(10), spotUsd: +snap.spotUsd, twapUsd: +snap.twapUsd, usd: +usd.toFixed(6), txHash, receipt: rc.id };
    });
  }

  async function claim(uid, userAddress, txHash, asset = "usdc") {
    if (asset === "tsra") return claimTsra(uid, userAddress, txHash);
    if (asset === "hype") return claimHype(uid, userAddress, txHash);
    if (asset === "usdc") return claimUsdc(uid, userAddress, txHash);
    if (asset === "khype" || asset === "ubtc") throw new AppError(409, "coming_soon", `Paying with ${asset.toUpperCase()} is not available yet.`);
    throw err.badRequest("asset must be usdc, hype or tsra.");
  }

  async function list(uid) {
    const { rows } = await db.query("SELECT tx_hash, amount_raw, credits, block_number, created_at, kind, price_usd, usd_value FROM deposits WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100", [uid]);
    return rows.map((r) => ({
      txHash: r.tx_hash,
      asset: r.kind || "usdc",
      amount: r.kind === "hype" ? Number(r.amount_raw) / 1e18 : r.kind === "tsra" ? Number(r.amount_raw) / 10 ** cfg.TOKEN_DECIMALS : Number(r.amount_raw) / 10 ** cfg.USDC_DECIMALS,
      usdc: r.kind === "hype" || r.kind === "tsra" ? null : Number(r.amount_raw) / 10 ** cfg.USDC_DECIMALS,
      usd: r.usd_value !== null && r.usd_value !== undefined ? Number(r.usd_value) : Number(r.amount_raw) / 10 ** cfg.USDC_DECIMALS,
      priceUsd: r.price_usd !== null && r.price_usd !== undefined ? Number(r.price_usd) : undefined,
      credits: fmtCredits(r.credits),
      explorer: cfg.CHAIN_EXPLORER_URL ? `${cfg.CHAIN_EXPLORER_URL.replace(/\/$/, "")}/tx/${r.tx_hash}` : undefined,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  /** Refund request: move unused credits into the payout queue. An admin pays it out manually. */
  async function requestRefund(uid, address, micro) {
    if (micro <= 0n) throw err.badRequest("Amount must be positive.");
    const usdc = (Number(micro) / 1e6) * cfg.CREDIT_PRICE_USDC;
    return db.tx(async (q) => {
      const bal = await L.lockBalance(q, uid);
      if (bal < micro) throw err.insufficient(micro, bal);
      const { rows } = await q.query(
        "INSERT INTO withdrawals(user_id, credits, usdc_amount, to_address) VALUES ($1,$2,$3,$4) RETURNING id, status, created_at",
        [uid, micro.toString(), usdc.toFixed(6), address],
      );
      await L.post(q, {
        key: `refund:${rows[0].id}`, kind: "refund_request", userId: uid, meta: { withdrawal: String(rows[0].id) },
        entries: [{ account: L.acct.user(uid), amount: -micro }, { account: L.acct.payouts, amount: micro }],
      });
      return { id: String(rows[0].id), credits: fmtCredits(micro), usdc: +usdc.toFixed(6), status: rows[0].status };
    });
  }

  async function resolveWithdrawal(wid, { status, payoutTx, note }) {
    return db.tx(async (q) => {
      const { rows } = await q.query("SELECT * FROM withdrawals WHERE id=$1 FOR UPDATE", [wid]);
      const w = rows[0];
      if (!w) throw err.notFound("Withdrawal not found.");
      if (w.status !== "pending") throw err.conflict(`Withdrawal is already ${w.status}.`);
      if (status === "rejected") {
        await L.post(q, {
          key: `refund-reject:${wid}`, kind: "adjust", userId: w.user_id, meta: { withdrawal: String(wid), note },
          entries: [{ account: L.acct.payouts, amount: -big(w.credits) }, { account: L.acct.user(w.user_id), amount: big(w.credits) }],
        });
      }
      await q.query("UPDATE withdrawals SET status=$2, payout_tx=$3, note=$4, updated_at=now() WHERE id=$1", [wid, status, payoutTx ?? null, note ?? null]);
      return { id: String(wid), status };
    });
  }

  return Object.assign(self, { info, claim, list, requestRefund, resolveWithdrawal, creditsFor, hypeCredits, hypePrice });
}
