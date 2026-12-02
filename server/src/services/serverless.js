// Serverless endpoints on Runpod Serverless (queue-based workers that scale to zero).
// Users deploy either their own container image (a Runpod queue worker) or a Hugging Face model with the
// official vLLM worker (https://github.com/runpod-workers/worker-vllm, env MODEL_NAME).
//
// Billing: Runpod reports executionTime (ms) per job on /status. We charge
//   execution seconds (rounded up, min 1) x rate_per_sec,
//   rate_per_sec = pool USD/hr (price.serverless from the GPU catalog) x SERVERLESS_MARKUP / 3600, in micro-credits.
// Runpod also bills cold starts and idle seconds that jobs do not report; SERVERLESS_MARKUP is set above GPU_MARKUP
// to cover them, and workers.min is always 0 so an unused endpoint costs nothing.
// Every charge creates a receipt and respects the API key's agent budget.
import { err, id, fmtCredits, big } from "../lib/util.js";
import * as L from "./ledger.js";
import { createReceipt } from "./receipts.js";

const DONE = new Set(["COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"]);
const HF_REPO = /^[A-Za-z0-9][\w.-]*\/[\w.-]+$/;
const IMAGE_REF = /^[a-z0-9][a-z0-9._\-/]*(:[\w.-]+)?(@sha256:[a-f0-9]{64})?$/;

export function serverlessService(ctx) {
  const { db, cfg, runpod, log = () => {} } = ctx;
  const need = () => {
    if (!runpod.configured) throw err.providerNotConfigured("Runpod");
  };
  const ratePerSec = (usdPerHour) => BigInt(Math.ceil((usdPerHour * cfg.SERVERLESS_MARKUP * 1e6) / 3600));

  /** GPU pools available for serverless, with our credits/hour. A pool's price is its most expensive member. */
  async function pools() {
    need();
    const gpus = await runpod.listServerlessGpus();
    const by = new Map();
    for (const g of gpus) {
      const usd = Number(g?.price?.serverless);
      if (!g.pool || !Number.isFinite(usd) || usd <= 0) continue;
      const p = by.get(g.pool) || { id: g.pool, usdPerHour: 0, vramGb: g.memory, gpus: [] };
      p.usdPerHour = Math.max(p.usdPerHour, usd);
      p.vramGb = Math.min(p.vramGb, g.memory);
      p.gpus.push(g.name);
      by.set(g.pool, p);
    }
    return [...by.values()]
      .map((p) => ({ id: p.id, vramGb: p.vramGb, gpus: p.gpus, creditsPerSecond: fmtCredits(ratePerSec(p.usdPerHour)), creditsPerHour: fmtCredits(ratePerSec(p.usdPerHour) * 3600n), _usd: p.usdPerHour }))
      .sort((a, b) => a._usd - b._usd);
  }

  const pub = (r) => ({
    id: r.id,
    name: r.name,
    source: r.source,
    image: r.image,
    model: r.model || undefined,
    gpuPool: r.gpu_pool,
    workersMax: r.workers_max,
    idleTimeout: r.idle_timeout,
    status: r.status,
    creditsPerSecond: fmtCredits(big(r.rate_per_sec)),
    chargedTotal: fmtCredits(big(r.charged_total)),
    url: `${cfg.PUBLIC_URL.replace(/\/$/, "")}/v1/serverless/${r.id}`,
    createdAt: new Date(r.created_at).toISOString(),
  });

  async function create(uid, b) {
    need();
    const count = await db.query("SELECT count(*)::int AS n FROM serverless_endpoints WHERE user_id=$1 AND status='active'", [uid]);
    if (count.rows[0].n >= cfg.SERVERLESS_MAX_ENDPOINTS_PER_USER) throw err.forbidden(`You can have up to ${cfg.SERVERLESS_MAX_ENDPOINTS_PER_USER} active endpoints.`);
    let image, env = {};
    if (b.source === "huggingface") {
      if (!HF_REPO.test(b.model || "")) throw err.badRequest("model must be a Hugging Face repo id like owner/name.");
      image = cfg.RUNPOD_VLLM_IMAGE;
      env = { MODEL_NAME: b.model };
    } else {
      if (!IMAGE_REF.test(b.image || "")) throw err.badRequest("image must be a public container image reference, e.g. owner/worker:1.0.");
      image = b.image;
    }
    const pool = (await pools()).find((p) => p.id === b.gpuPool);
    if (!pool) throw err.badRequest("Unknown or unavailable GPU pool. List pools with GET /v1/serverless/pools.");
    const rate = ratePerSec(pool._usd);
    const workersMax = Math.min(Math.max(1, b.workersMax ?? 1), cfg.SERVERLESS_MAX_WORKERS);
    const idleTimeout = Math.min(Math.max(5, b.idleTimeout ?? 5), 600);
    const sid = id("sle", 10);
    const ep = await runpod.createEndpoint({
      name: `tensora-${sid}`,
      type: "QUEUE",
      image,
      env,
      gpu: { pools: [pool.id], count: 1 },
      workers: { min: 0, max: workersMax, idleTimeout },
      scaling: { type: "QUEUE_DELAY", queueDelay: 4 },
    });
    if (!ep?.id) throw err.provider("Runpod", "endpoint create returned no id", ep);
    await db.query(
      `INSERT INTO serverless_endpoints(id, user_id, name, source, image, model, gpu_pool, workers_max, idle_timeout, provider_endpoint_id, cost_per_hour, rate_per_sec, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active')`,
      [sid, uid, b.name || sid, b.source, image, b.model || null, pool.id, workersMax, idleTimeout, ep.id, pool._usd.toFixed(6), rate.toString()],
    );
    return get(uid, sid);
  }

  async function row(uid, sid) {
    const { rows } = await db.query("SELECT * FROM serverless_endpoints WHERE id=$1 AND user_id=$2", [sid, uid]);
    if (!rows[0]) throw err.notFound("Endpoint not found.");
    return rows[0];
  }
  async function get(uid, sid) {
    return pub(await row(uid, sid));
  }
  async function list(uid) {
    const { rows } = await db.query("SELECT * FROM serverless_endpoints WHERE user_id=$1 AND status<>'deleted' ORDER BY created_at DESC", [uid]);
    return rows.map(pub);
  }
  async function remove(uid, sid) {
    need();
    const r = await row(uid, sid);
    if (r.status === "deleted") return pub(r);
    await runpod.deleteEndpoint(r.provider_endpoint_id);
    await db.query("UPDATE serverless_endpoints SET status='deleted', updated_at=now() WHERE id=$1", [sid]);
    return get(uid, sid);
  }

  /** Charge a finished job once (idempotent on the job id). */
  async function settleJob(job, ep, st) {
    if (job.charged > 0 || job.receipt_id) return;
    const execMs = Math.max(0, Number(st.executionTime || 0));
    const secs = BigInt(Math.max(1, Math.ceil(execMs / 1000)));
    const perks = ctx.tsra ? await ctx.tsra.perksFor(job.user_id) : null;
    const discountPct = perks?.tier ? perks.discountPct : 0;
    const amount = discountPct ? ctx.tsra.discounted(big(ep.rate_per_sec) * secs, discountPct) : big(ep.rate_per_sec) * secs;
    await db.tx(async (q) => {
      const r = await L.charge(q, { uid: job.user_id, amount, key: `serverless:${job.id}`, apiKeyId: job.api_key_id, kind: "meter", meta: { serverlessJob: job.id, endpoint: ep.id, seconds: String(secs), ...(discountPct ? { discountPct } : {}) } });
      let rid = null;
      if (r.charged > 0n) {
        const rc = await createReceipt(q, {
          userId: job.user_id,
          kind: "serverless_seconds",
          body: { endpoint: ep.id, job: job.id, pool: ep.gpu_pool, seconds: String(secs), credits: fmtCredits(r.charged), user: String(job.user_id), ...(discountPct ? { tsraDiscountPct: String(discountPct) } : {}) },
        });
        rid = rc.id;
      }
      await q.query("UPDATE serverless_jobs SET charged=$2, receipt_id=$3, updated_at=now() WHERE id=$1", [job.id, r.charged.toString(), rid]);
      await q.query("UPDATE serverless_endpoints SET charged_total=charged_total+$2, updated_at=now() WHERE id=$1", [ep.id, r.charged.toString()]);
    });
  }

  async function applyStatus(job, ep, st) {
    const status = String(st.status || job.status);
    await db.query("UPDATE serverless_jobs SET status=$2, execution_ms=$3, delay_ms=$4, output=$5, error=$6, updated_at=now() WHERE id=$1", [
      job.id, status, st.executionTime ?? null, st.delayTime ?? null, st.output !== undefined ? JSON.stringify(st.output) : null, st.error ? String(st.error).slice(0, 2000) : null,
    ]);
    if (DONE.has(status) && (status === "COMPLETED" || Number(st.executionTime) > 0)) await settleJob({ ...job, status }, ep, st);
  }

  async function invoke(uid, apiKeyId, sid, input, { sync = false } = {}) {
    need();
    const ep = await row(uid, sid);
    if (ep.status !== "active") throw err.conflict("This endpoint was deleted.");
    const minNeed = big(ep.rate_per_sec) * BigInt(cfg.SERVERLESS_MIN_BALANCE_SECONDS);
    await db.tx(async (q) => {
      const bal = await L.lockBalance(q, uid);
      if (bal < minNeed) throw err.insufficient(minNeed, bal);
      await L.checkKeyBudget(q, apiKeyId, minNeed);
    });
    const jid = id("slj", 10);
    const st = sync ? await runpod.jobRunSync(ep.provider_endpoint_id, input) : await runpod.jobRun(ep.provider_endpoint_id, input);
    if (!st?.id) throw err.provider("Runpod", "job submit returned no id", st);
    await db.query("INSERT INTO serverless_jobs(id, endpoint_id, user_id, api_key_id, provider_job_id, status) VALUES ($1,$2,$3,$4,$5,$6)", [
      jid, sid, uid, apiKeyId ?? null, st.id, String(st.status || "IN_QUEUE"),
    ]);
    const job = (await db.query("SELECT * FROM serverless_jobs WHERE id=$1", [jid])).rows[0];
    await applyStatus(job, ep, st);
    return jobView(uid, jid);
  }

  async function jobRow(uid, jid) {
    const { rows } = await db.query("SELECT * FROM serverless_jobs WHERE id=$1 AND user_id=$2", [jid, uid]);
    if (!rows[0]) throw err.notFound("Job not found.");
    return rows[0];
  }
  async function jobView(uid, jid) {
    const j = await jobRow(uid, jid);
    return {
      id: j.id,
      endpoint: j.endpoint_id,
      status: j.status,
      executionMs: j.execution_ms === null ? null : Number(j.execution_ms),
      delayMs: j.delay_ms === null ? null : Number(j.delay_ms),
      output: j.output ?? undefined,
      error: j.error ?? undefined,
      charged: fmtCredits(big(j.charged)),
      receipt: j.receipt_id ?? undefined,
      createdAt: new Date(j.created_at).toISOString(),
    };
  }

  /** Refresh one job from Runpod (used by GET and by the background poller). */
  async function refresh(job) {
    if (DONE.has(job.status)) return;
    const ep = (await db.query("SELECT * FROM serverless_endpoints WHERE id=$1", [job.endpoint_id])).rows[0];
    const st = await runpod.jobStatus(ep.provider_endpoint_id, job.provider_job_id);
    await applyStatus(job, ep, st);
  }
  async function job(uid, jid) {
    const j = await jobRow(uid, jid);
    if (runpod.configured) await refresh(j).catch((e) => log(`serverless refresh ${jid}: ${e.message}`));
    return jobView(uid, jid);
  }
  async function cancel(uid, jid) {
    need();
    const j = await jobRow(uid, jid);
    if (DONE.has(j.status)) return jobView(uid, jid);
    const ep = (await db.query("SELECT * FROM serverless_endpoints WHERE id=$1", [j.endpoint_id])).rows[0];
    await runpod.jobCancel(ep.provider_endpoint_id, j.provider_job_id);
    await refresh({ ...j }).catch(() => {});
    return jobView(uid, jid);
  }
  async function jobs(uid, sid) {
    const { rows } = await db.query("SELECT id FROM serverless_jobs WHERE user_id=$1 AND endpoint_id=$2 ORDER BY created_at DESC LIMIT 50", [uid, sid]);
    return Promise.all(rows.map((r) => jobView(uid, r.id)));
  }

  /** Background: poll open jobs, settle finished ones. */
  async function pollOpen() {
    const { rows } = await db.query("SELECT * FROM serverless_jobs WHERE status IN ('IN_QUEUE','IN_PROGRESS') AND created_at > now() - interval '24 hours' ORDER BY created_at LIMIT 100");
    for (const j of rows) await refresh(j).catch((e) => log(`serverless poll ${j.id}: ${e.message}`));
    return rows.length;
  }

  return { pools, create, list, get, remove, invoke, job, jobs, cancel, pollOpen, ratePerSec };
}

