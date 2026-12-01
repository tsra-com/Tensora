// x402 v2, "exact" scheme (spec: https://github.com/coinbase/x402 specs/x402-specification-v2.md,
// specs/transports-v2/http.md, specs/schemes/exact/scheme_exact_evm.md).
// HTTP transport: server answers 402 with a base64 PAYMENT-REQUIRED header; client retries with a
// base64 PAYMENT-SIGNATURE header (we also accept the legacy v1 X-PAYMENT header); server returns
// PAYMENT-RESPONSE with the settlement result. Verification and settlement go through a facilitator
// (POST {facilitator}/verify and /settle with { x402Version, paymentPayload, paymentRequirements }).
// We settle BEFORE running the paid work, so a provider call is never made without confirmed payment.
import { err, AppError, fmtCredits } from "../lib/util.js";
import * as L from "./ledger.js";
import { createReceipt } from "./receipts.js";

export const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64");
export const unb64 = (s) => JSON.parse(Buffer.from(s, "base64").toString("utf8"));

export function x402Service({ db, cfg, fetchImpl = fetch }) {
  /** micro-credits -> USDC atomic units (6 decimals), rounded up so we never undercharge */
  const usdcAtomic = (micro) => {
    const priceMicro = BigInt(Math.round(cfg.CREDIT_PRICE_USDC * 1e6));
    return (micro * priceMicro + 999_999n) / 1_000_000n;
  };

  function requirements(micro, resourceUrl, description) {
    const req = {
      scheme: "exact",
      network: cfg.X402_NETWORK,
      amount: usdcAtomic(micro).toString(),
      asset: cfg.X402_ASSET,
      payTo: cfg.X402_PAY_TO,
      maxTimeoutSeconds: cfg.X402_MAX_TIMEOUT_SECONDS,
      extra: { name: cfg.X402_ASSET_NAME, version: cfg.X402_ASSET_VERSION, ...(cfg.X402_TRANSFER_METHOD !== "eip3009" ? { assetTransferMethod: cfg.X402_TRANSFER_METHOD } : {}) },
    };
    const paymentRequired = {
      x402Version: 2,
      error: "PAYMENT-SIGNATURE header is required",
      resource: { url: resourceUrl, description, mimeType: "application/json", serviceName: cfg.BRAND_NAME.slice(0, 32) },
      accepts: [req],
    };
    return { req, paymentRequired };
  }

  async function facilitator(path, body) {
    const res = await fetchImpl(cfg.X402_FACILITATOR_URL.replace(/\/$/, "") + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(cfg.X402_FACILITATOR_AUTH ? { Authorization: cfg.X402_FACILITATOR_AUTH } : {}) },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, body: json };
  }

  /**
   * Gate a paid request. Returns { paid:false, status:402, headers, body } when payment is missing/invalid,
   * or { paid:true, payer, settlement, headers, uid } once the payment settled and credits were booked.
   */
  async function charge({ headerValue, micro, resourceUrl, description }) {
    if (!cfg.x402Enabled) throw new AppError(503, "x402_not_configured", "x402 payments are not configured on this server yet.");
    const { req, paymentRequired } = requirements(micro, resourceUrl, description);
    const need402 = (error, extraHeaders = {}) => ({
      paid: false,
      status: 402,
      headers: { "PAYMENT-REQUIRED": b64({ ...paymentRequired, error }), ...extraHeaders },
      body: { ...paymentRequired, error },
    });
    if (!headerValue) return need402("PAYMENT-SIGNATURE header is required");

    let payload;
    try {
      payload = unb64(headerValue);
    } catch {
      return need402("PAYMENT-SIGNATURE is not valid base64 JSON");
    }
    const accepted = payload.accepted || {};
    const mismatch = ["scheme", "network", "asset", "payTo"].find((k) => String(accepted[k] || "").toLowerCase() !== String(req[k]).toLowerCase());
    if (mismatch) return need402(`accepted.${mismatch} does not match the payment requirements`);
    if (BigInt(accepted.amount || 0) < BigInt(req.amount)) return need402("accepted.amount is lower than the price");

    const auth = payload.payload?.authorization || payload.payload?.permit2Authorization || {};
    const nonceKey = `${req.network}:${String(auth.from || "").toLowerCase()}:${String(auth.nonce || "")}`;
    if (!auth.nonce) return need402("payment payload has no nonce");
    const seen = await db.query("SELECT 1 FROM x402_payments WHERE nonce_key=$1", [nonceKey]);
    if (seen.rows.length) return need402("this payment was already used");

    const body = { x402Version: 2, paymentPayload: payload, paymentRequirements: req };
    const v = await facilitator("/verify", body);
    if (!v.body?.isValid) return need402(`payment invalid: ${v.body?.invalidReason || `facilitator ${v.status}`}`);
    const s = await facilitator("/settle", body);
    const settlement = { success: Boolean(s.body?.success), transaction: s.body?.transaction || "", network: req.network, payer: s.body?.payer || v.body.payer, errorReason: s.body?.errorReason };
    if (!settlement.success) return need402(`settlement failed: ${settlement.errorReason || s.status}`, { "PAYMENT-RESPONSE": b64(settlement) });

    const payer = String(settlement.payer || auth.from).toLowerCase();
    const uid = await db.tx(async (q) => {
      const u = await q.query("INSERT INTO users(address) VALUES ($1) ON CONFLICT (address) DO UPDATE SET address=EXCLUDED.address RETURNING id", [payer]);
      const id = u.rows[0].id;
      await q.query("INSERT INTO x402_payments(payer, network, amount, nonce_key, transaction, resource) VALUES ($1,$2,$3,$4,$5,$6)", [
        payer, req.network, req.amount, nonceKey, settlement.transaction, resourceUrl,
      ]);
      // Book the payment as credits on the payer's account; the paid work then spends them.
      await L.post(q, {
        key: `x402:${nonceKey}`, kind: "x402", userId: id, meta: { tx: settlement.transaction, usdcAtomic: req.amount },
        entries: [{ account: L.acct.x402, amount: -micro }, { account: L.acct.user(id), amount: micro }],
      });
      await createReceipt(q, { userId: id, kind: "x402", body: { network: req.network, tx: settlement.transaction, usdcAtomic: req.amount, credits: fmtCredits(micro), user: String(id) } });
      return String(id);
    });
    return { paid: true, uid, payer, settlement, headers: { "PAYMENT-RESPONSE": b64(settlement) } };
  }

  return { charge, requirements, usdcAtomic };
}
