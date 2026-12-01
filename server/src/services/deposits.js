// USDC deposits: the user sends USDC to TREASURY_ADDRESS on CHAIN_ID, then submits the tx hash.
// We verify the receipt onchain: success, enough confirmations, a USDC Transfer log from the
// user's own wallet to the treasury, not used before. Credits = amount / CREDIT_PRICE_USDC.
import { parseEventLogs, erc20Abi, getAddress } from "viem";
import { err, MICRO, fmtCredits, AppError, big } from "../lib/util.js";
import * as L from "./ledger.js";
import { createReceipt } from "./receipts.js";

export function depositsService({ db, cfg, chainClient }) {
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
      payWithToken: cfg.tokenLaunched ? "coming_soon" : "token_not_launched",
    };
  }

  /** usdc raw units -> micro-credits, truncated (never rounded up). */
  const creditsFor = (raw) => {
    const usdcMicro = (raw * MICRO) / 10n ** BigInt(cfg.USDC_DECIMALS); // USDC in micro units
    const priceMicro = BigInt(Math.round(cfg.CREDIT_PRICE_USDC * 1e6));
    return (usdcMicro * MICRO) / priceMicro;
  };

  async function claim(uid, userAddress, txHash) {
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
        `INSERT INTO deposits(user_id, chain_id, tx_hash, log_index, asset, amount_raw, credits, block_number)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
        [uid, cfg.CHAIN_ID, txHash.toLowerCase(), match.logIndex, usdc.toLowerCase(), raw.toString(), credits.toString(), receipt.blockNumber.toString()],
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
      return { credited: fmtCredits(credits), usdc: usdcAmount, txHash, receipt: rc.id };
    });
  }

  async function list(uid) {
    const { rows } = await db.query("SELECT tx_hash, amount_raw, credits, block_number, created_at FROM deposits WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100", [uid]);
    return rows.map((r) => ({
      txHash: r.tx_hash,
      usdc: Number(r.amount_raw) / 10 ** cfg.USDC_DECIMALS,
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

  return { info, claim, list, requestRefund, resolveWithdrawal, creditsFor };
}
