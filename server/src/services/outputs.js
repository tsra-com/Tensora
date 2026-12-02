// Outputs (fal.ai): reserve credits -> submit to fal queue -> poll -> settle (charge) or release (refund).
import { id as newId, err, fmtCredits, big } from "../lib/util.js";
import * as L from "./ledger.js";
import { buildInput, priceFor } from "./models.js";
import { createReceipt } from "./receipts.js";
import { extractUrls } from "../providers/fal.js";


export function outputsService({ db, cfg, fal, tsra, log = () => {} }) {
  const webhookUrl = () =>
    cfg.FAL_WEBHOOK_SECRET ? `${cfg.PUBLIC_URL.replace(/\/$/, "")}/v1/webhooks/fal/${cfg.FAL_WEBHOOK_SECRET}` : undefined;

  async function quote(modelId, params) {
    const { rows } = await db.query("SELECT * FROM models WHERE id=$1", [modelId]);
    const m = rows[0];
    if (!m) throw err.notFound(`Unknown model "${modelId}".`);
    if (!m.enabled || !m.provider_model) throw err.badRequest(`Model "${modelId}" is not available yet.`);
    const { input, units } = buildInput(m, params);
    return { model: m, input, units, price: priceFor(m, units) };
  }

  /** $TSRA holder perks for this output: a free daily image, else the tier discount. Runs inside the reserve tx. */
  async function applyPerks(q, uid, q0, perks) {
    if (!perks || !perks.tier) return { price: q0.price, discountPct: 0, free: false };
    if (q0.model.type === "image" && perks.freeImagesLeft > 0 && (await tsra.takeFreeImage(q, uid, perks.freeImagesPerDay)))
      return { price: 0n, discountPct: 0, free: true };
    return { price: tsra.discounted(q0.price, perks.discountPct), discountPct: perks.discountPct, free: false };
  }

  /** Create an output for a user. Returns the output row (public shape). */
  async function create({ uid, apiKeyId, modelId, params, idempotencyKey }) {
    if (!fal.configured) throw err.providerNotConfigured("fal.ai");
    const q0 = await quote(modelId, params);
    const perks = tsra ? await tsra.perksFor(uid) : null;
    const oid = newId("out");
    const key = idempotencyKey ? `out:${uid}:${idempotencyKey}` : `reserve:${oid}`;
    if (idempotencyKey) {
      const ex = await db.query("SELECT o.* FROM outputs o JOIN ledger_txns t ON t.meta->>'output'=o.id WHERE t.idempotency_key=$1", [key]);
      if (ex.rows[0]) return toPublic(ex.rows[0]);
    }
    await db.tx(async (q) => {
      const p = await applyPerks(q, uid, q0, perks);
      const meta = { output: oid, model: modelId, ...(p.discountPct ? { discountPct: p.discountPct } : {}), ...(p.free ? { freePerk: true } : {}) };
      await L.reserve(q, { uid, amount: p.price, key, apiKeyId, meta });
      await q.query(
        `INSERT INTO outputs(id, user_id, api_key_id, model_id, input, units, price, status, discount_pct, free_perk) VALUES ($1,$2,$3,$4,$5,$6,$7,'queued',$8,$9)`,
        [oid, uid, apiKeyId ?? null, modelId, JSON.stringify(q0.input), q0.units, p.price.toString(), p.discountPct, p.free],
      );
    });
    try {
      const sub = await fal.submit(q0.model.provider_model, q0.input, webhookUrl());
      await db.query(
        "UPDATE outputs SET provider_request=$2, status_url=$3, response_url=$4, status='running', updated_at=now() WHERE id=$1",
        [oid, sub.request_id, sub.status_url, sub.response_url],
      );
    } catch (e) {
      await fail(oid, `submit: ${e.message}`);
      throw e;
    }
    return get(uid, oid);
  }

  async function fail(oid, reason) {
    await db.tx(async (q) => {
      const { rows } = await q.query("SELECT * FROM outputs WHERE id=$1 FOR UPDATE", [oid]);
      const o = rows[0];
      if (!o || o.status === "completed" || o.status === "failed") return;
      await L.release(q, { uid: o.user_id, held: big(o.price), key: `release:${oid}`, apiKeyId: o.api_key_id, meta: { output: oid, reason } });
      if (o.free_perk && tsra) await tsra.giveBackFreeImage(q, o.user_id, new Date(o.created_at).toISOString().slice(0, 10));
      await q.query("UPDATE outputs SET status='failed', error=$2, updated_at=now() WHERE id=$1", [oid, String(reason).slice(0, 500)]);
    });
  }

  async function complete(oid, result) {
    return db.tx(async (q) => {
      const { rows } = await q.query("SELECT * FROM outputs WHERE id=$1 FOR UPDATE", [oid]);
      const o = rows[0];
      if (!o || o.status === "completed" || o.status === "failed") return;
      const price = big(o.price);
      await L.settle(q, { uid: o.user_id, held: price, charge: price, key: `settle:${oid}`, apiKeyId: o.api_key_id, meta: { output: oid } });
      const rc = await createReceipt(q, {
        userId: o.user_id,
        kind: "output",
        body: {
          output: oid, model: o.model_id, units: String(o.units), credits: fmtCredits(price), user: String(o.user_id),
          ...(o.discount_pct ? { tsraDiscountPct: String(o.discount_pct) } : {}),
          ...(o.free_perk ? { tsraFreeDaily: "true" } : {}),
        },
      });
      await q.query("UPDATE outputs SET status='completed', result=$2, urls=$3, receipt_id=$4, updated_at=now() WHERE id=$1", [
        oid, JSON.stringify(result), JSON.stringify(extractUrls(result)), rc.id,
      ]);
    });
  }

  /** Poll one running output. */
  async function poll(o) {
    if (!o.status_url) return;
    let st;
    try {
      st = await fal.status(o.status_url);
    } catch (e) {
      log(`fal status error ${o.id}: ${e.message}`);
      // Give up after 2 hours without a usable status.
      if (Date.now() - new Date(o.created_at).getTime() > 2 * 3600e3) await fail(o.id, "timed out");
      return;
    }
    if (st.status !== "COMPLETED") return;
    const r = await fal.result(o.response_url);
    if (r.ok) await complete(o.id, r.body);
    else await fail(o.id, st.error || r.body?.detail || `model error (${r.status})`);
  }

  async function pollOpen() {
    const { rows } = await db.query("SELECT * FROM outputs WHERE status IN ('queued','running') ORDER BY created_at LIMIT 50");
    for (const o of rows) {
      if (o.status === "queued" && Date.now() - new Date(o.created_at).getTime() > 10 * 60e3) {
        await fail(o.id, "never submitted");
        continue;
      }
      await poll(o);
    }
  }

  /** Webhook: treat it only as a hint and re-check through the authenticated status API. */
  async function onWebhook(requestId) {
    const { rows } = await db.query("SELECT * FROM outputs WHERE provider_request=$1", [requestId]);
    if (rows[0]) await poll(rows[0]);
  }

  async function get(uid, oid) {
    const { rows } = await db.query("SELECT * FROM outputs WHERE id=$1 AND user_id=$2", [oid, uid]);
    if (!rows[0]) throw err.notFound("Output not found.");
    return toPublic(rows[0]);
  }
  async function list(uid, limit = 50) {
    const { rows } = await db.query("SELECT * FROM outputs WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2", [uid, limit]);
    return rows.map(toPublic);
  }
  return { quote, applyPerks, create, poll, pollOpen, onWebhook, get, list, fail, complete };
}

export const toPublic = (o) => ({
  id: o.id,
  model: o.model_id,
  status: o.status,
  input: o.input,
  units: Number(o.units),
  credits: fmtCredits(o.price),
  ...(o.discount_pct ? { discountPct: Number(o.discount_pct) } : {}),
  ...(o.free_perk ? { freePerk: true } : {}),
  urls: o.urls || [],
  error: o.error || undefined,
  receipt: o.receipt_id || undefined,
  createdAt: new Date(o.created_at).toISOString(),
  updatedAt: new Date(o.updated_at).toISOString(),
});
