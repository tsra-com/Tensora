// GPU rental on Runpod: catalog with live availability, create/start/stop/terminate pods,
// per-second metering (charged every minute), auto-stop on empty balance or agent budget,
// idle stop, and terminate-on-start-timeout (no charge is ever made before a pod is RUNNING).
import { id as newId, err, big, fmtCredits, MICRO, AppError } from "../lib/util.js";
import * as L from "./ledger.js";
import { createReceipt } from "./receipts.js";

const toMicroPerSec = (usdPerHour, markup) => {
  // credits/hour = usd/hour x markup ; micro-credits/sec = that x 1e6 / 3600 (rounded up to stay >= cost)
  const microPerHour = BigInt(Math.ceil(Number(usdPerHour) * markup * 1e6));
  return (microPerHour + 3599n) / 3600n;
};

export function gpusService(ctx) {
  const { db, cfg, runpod, log = () => {} } = ctx;
  let cache = { at: 0, data: null };

  async function catalog() {
    if (!runpod.configured) throw err.providerNotConfigured("Runpod");
    if (cache.data && Date.now() - cache.at < 60_000) return cache.data;
    const gpus = await runpod.listGpuTypes();
    const cloud = cfg.RUNPOD_CLOUD.toLowerCase();
    const data = gpus
      .filter((g) => g[cloud] && g.price?.[cloud] > 0)
      .map((g) => {
        const credits = +(g.price[cloud] * cfg.GPU_MARKUP).toFixed(4);
        return {
          id: g.id,
          name: g.name,
          vram: g.memory,
          manufacturer: g.manufacturer,
          availability: g.availability ?? null,
          creditsPerHour: credits,
          usdcPerHour: +(credits * cfg.CREDIT_PRICE_USDC).toFixed(4),
          creditsPerSecond: +(credits / 3600).toFixed(8),
        };
      })
      .sort((a, b) => a.creditsPerHour - b.creditsPerHour);
    cache = { at: Date.now(), data };
    return data;
  }

  async function sshKeysFor(uid) {
    const { rows } = await db.query("SELECT public_key FROM ssh_keys WHERE user_id=$1 ORDER BY id", [uid]);
    return rows.map((r) => r.public_key);
  }

  /** Rent a GPU. gpuId must be a Runpod GPU type id from catalog(). */
  async function rent({ uid, apiKeyId, gpuId, count = 1, image, diskGb, name }) {
    const list = await catalog();
    const g = list.find((x) => x.id === gpuId);
    if (!g) throw err.badRequest("Unknown or unavailable GPU type.", { gpuId });
    const perSec = toMicroPerSec(g.creditsPerHour / cfg.GPU_MARKUP, cfg.GPU_MARKUP) * BigInt(count);
    const minNeeded = perSec * BigInt(cfg.POD_MIN_PREPAID_MIN * 60);
    const bal = await L.balanceOf(db, L.acct.user(uid));
    if (bal < minNeeded) throw err.insufficient(minNeeded, bal);
    await L.checkKeyBudget(db, apiKeyId, minNeeded);
    const keys = await sshKeysFor(uid);
    if (!keys.length) throw err.badRequest("Add an SSH key first so you can connect to the GPU.");

    const iid = newId("ins");
    await db.query(
      `INSERT INTO instances(id, user_id, api_key_id, gpu_type, gpu_count, status, rate_per_sec) VALUES ($1,$2,$3,$4,$5,'provisioning',$6)`,
      [iid, uid, apiKeyId ?? null, gpuId, count, perSec.toString()],
    );
    const req = {
      name: name || `${cfg.BRAND_NAME.toLowerCase()}-${iid}`,
      image: image || cfg.RUNPOD_DEFAULT_IMAGE,
      disk: diskGb || cfg.RUNPOD_CONTAINER_DISK_GB,
      ports: ["22/tcp", "8888/http"],
      env: { PUBLIC_KEY: keys.join("\n") },
      cloud: cfg.RUNPOD_CLOUD,
      gpu: { id: gpuId, count },
      startSsh: true,
      startJupyter: true,
    };
    let created;
    try {
      created = await runpod.createPod(req);
    } catch (e) {
      await db.query("UPDATE instances SET status='failed', stop_reason=$2, updated_at=now() WHERE id=$1", [iid, `create: ${e.message}`.slice(0, 300)]);
      throw e;
    }
    if (created.queued) {
      // No capacity right now. We do not hold users in a queue: cancel and report.
      await runpod.cancelQueued(created.pod.id).catch(() => {});
      await db.query("UPDATE instances SET status='failed', stop_reason='no_capacity', updated_at=now() WHERE id=$1", [iid]);
      throw new AppError(503, "no_capacity", "No GPU of this type is free right now. Try another GPU or retry shortly.");
    }
    await syncFromPod(iid, created.pod);
    return get(uid, iid);
  }

  /** Copy provider state into our row. */
  async function syncFromPod(iid, pod) {
    const running = pod.status === "RUNNING";
    const ssh = pod.ssh ? { proxy: pod.ssh.proxy?.command ?? null, direct: pod.ssh.direct?.command ?? null } : null;
    // Runpod HTTP proxy format: https://[POD_ID]-[INTERNAL_PORT].proxy.runpod.net (docs.runpod.io/pods/configuration/expose-ports)
    const jup = running ? `https://${pod.id}-8888.proxy.runpod.net` : null;
    await db.query(
      `UPDATE instances SET provider_pod_id=$2, provider_status=$3, cost_per_hour=$4, ssh=COALESCE($5, ssh), jupyter_url=COALESCE($6, jupyter_url),
         status = CASE WHEN $3='RUNNING' THEN 'running' WHEN $3 IN ('EXITED') AND status <> 'terminated' THEN 'stopped'
                       WHEN $3='TERMINATED' THEN 'terminated' WHEN $3='ERROR' THEN 'failed' ELSE status END,
         running_since = CASE WHEN $3='RUNNING' AND running_since IS NULL THEN now() ELSE running_since END,
         last_metered_at = CASE WHEN $3='RUNNING' AND last_metered_at IS NULL THEN now() ELSE last_metered_at END,
         updated_at=now()
       WHERE id=$1`,
      [iid, pod.id, pod.status, pod.cost ?? null, ssh ? JSON.stringify(ssh) : null, jup],
    );
    return running;
  }

  /** Charge a running instance for the seconds since last_metered_at. */
  async function meter(row, now = new Date()) {
    if (row.status !== "running" || !row.last_metered_at) return { charged: 0n };
    const secs = BigInt(Math.floor((now.getTime() - new Date(row.last_metered_at).getTime()) / 1000));
    if (secs <= 0n) return { charged: 0n };
    // Prefer the pod's actual billed rate from Runpod when known.
    const rate = row.cost_per_hour ? toMicroPerSec(row.cost_per_hour, cfg.GPU_MARKUP) : big(row.rate_per_sec);
    const perks = ctx.tsra ? await ctx.tsra.perksFor(row.user_id) : null;
    const discountPct = perks?.tier ? perks.discountPct : 0;
    const amount = discountPct ? ctx.tsra.discounted(rate * secs, discountPct) : rate * secs;
    let out = { charged: 0n, remaining: 0n, budgetHit: false };
    await db.tx(async (q) => {
      let budgetHit = false;
      try {
        await L.checkKeyBudget(q, row.api_key_id, amount);
      } catch {
        budgetHit = true;
      }
      const key = `meter:${row.id}:${new Date(row.last_metered_at).getTime()}`;
      const r = await L.charge(q, { uid: row.user_id, amount, key, apiKeyId: row.api_key_id, meta: { instance: row.id, seconds: String(secs), ...(discountPct ? { discountPct } : {}) } });
      if (r.charged > 0n) {
        await createReceipt(q, {
          userId: row.user_id,
          kind: "gpu_seconds",
          body: { instance: row.id, gpu: row.gpu_type, count: row.gpu_count, seconds: String(secs), credits: fmtCredits(r.charged), user: String(row.user_id), ...(discountPct ? { tsraDiscountPct: String(discountPct) } : {}) },
        });
      }
      await q.query("UPDATE instances SET last_metered_at=$2, charged_total=charged_total+$3, updated_at=now() WHERE id=$1", [
        row.id, now.toISOString(), r.charged.toString(),
      ]);
      out = { ...r, budgetHit };
    });
    return out;
  }

  async function stop(uid, iid, reason = "user") {
    const row = await getRow(uid, iid);
    if (!["running", "provisioning"].includes(row.status)) throw err.conflict(`Instance is ${row.status}.`);
    await meter(row);
    if (row.provider_pod_id) await runpod.action(row.provider_pod_id, "stop");
    await db.query("UPDATE instances SET status='stopped', stopped_at=now(), stop_reason=$2, last_metered_at=NULL, idle_since=NULL, updated_at=now() WHERE id=$1", [iid, reason]);
    log(`stopped ${iid} (${reason})`);
    return get(uid, iid);
  }

  async function start(uid, iid) {
    const row = await getRow(uid, iid);
    if (row.status !== "stopped") throw err.conflict(`Instance is ${row.status}.`);
    const need = big(row.rate_per_sec) * BigInt(cfg.POD_MIN_PREPAID_MIN * 60);
    const bal = await L.balanceOf(db, L.acct.user(uid));
    if (bal < need) throw err.insufficient(need, bal);
    const pod = await runpod.action(row.provider_pod_id, "start");
    await db.query("UPDATE instances SET status='provisioning', running_since=NULL, stopped_at=NULL, stop_reason=NULL, created_at=created_at, updated_at=now() WHERE id=$1", [iid]);
    if (pod) await syncFromPod(iid, pod);
    return get(uid, iid);
  }

  async function terminate(uid, iid, reason = "user") {
    const row = await getRow(uid, iid);
    if (row.status === "terminated") return get(uid, iid);
    if (row.status === "running") await meter(row);
    if (row.provider_pod_id) await runpod.terminate(row.provider_pod_id).catch((e) => {
      if (e.details && /404/.test(e.message)) return; // already gone
      throw e;
    });
    await db.query("UPDATE instances SET status='terminated', stopped_at=COALESCE(stopped_at, now()), stop_reason=COALESCE(stop_reason,$2), last_metered_at=NULL, updated_at=now() WHERE id=$1", [iid, reason]);
    return get(uid, iid);
  }

  /** Background job: sync, meter, enforce balance/budget/idle/start-timeout rules. */
  async function tick(now = new Date()) {
    const { rows } = await db.query("SELECT * FROM instances WHERE status IN ('provisioning','running','stopped') ORDER BY created_at LIMIT 200");
    for (let row of rows) {
      try {
        if (!row.provider_pod_id) continue;
        if (row.status === "stopped") {
          if (row.stopped_at && now - new Date(row.stopped_at) > cfg.STOPPED_POD_TERMINATE_MIN * 60e3) await terminate(row.user_id, row.id, "stopped_timeout");
          continue;
        }
        const pod = await runpod.getPod(row.provider_pod_id);
        await syncFromPod(row.id, pod);
        row = await getRow(row.user_id, row.id);
        if (row.status === "provisioning") {
          if (now - new Date(row.created_at) > cfg.POD_START_TIMEOUT_MIN * 60e3) {
            await terminate(row.user_id, row.id, "start_timeout"); // never charged: metering only starts once RUNNING
          }
          continue;
        }
        if (row.status !== "running") continue;
        const m = await meter(row, now);
        if (m.remaining === 0n && m.charged >= 0n) {
          const bal = await L.balanceOf(db, L.acct.user(row.user_id));
          if (bal === 0n) {
            await stop(row.user_id, row.id, "balance_empty");
            continue;
          }
        }
        if (m.budgetHit) {
          await stop(row.user_id, row.id, "agent_budget");
          continue;
        }
        const utils = (pod.runtime?.gpus || []).map((g) => g.util ?? 0);
        const idle = utils.length > 0 && Math.max(...utils) < cfg.POD_IDLE_UTIL_PCT;
        if (idle) {
          if (!row.idle_since) await db.query("UPDATE instances SET idle_since=$2 WHERE id=$1", [row.id, now.toISOString()]);
          else if (now - new Date(row.idle_since) > cfg.POD_IDLE_STOP_MIN * 60e3) await stop(row.user_id, row.id, "idle");
        } else if (row.idle_since) {
          await db.query("UPDATE instances SET idle_since=NULL WHERE id=$1", [row.id]);
        }
      } catch (e) {
        log(`gpu tick ${row.id}: ${e.message}`);
      }
    }
  }

  async function getRow(uid, iid) {
    const { rows } = await db.query("SELECT * FROM instances WHERE id=$1 AND user_id=$2", [iid, uid]);
    if (!rows[0]) throw err.notFound("Instance not found.");
    return rows[0];
  }
  async function get(uid, iid) {
    return toPublic(await getRow(uid, iid));
  }
  async function list(uid) {
    const { rows } = await db.query("SELECT * FROM instances WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100", [uid]);
    return rows.map(toPublic);
  }
  return { catalog, rent, stop, start, terminate, tick, meter, list, get, syncFromPod };
}

export const toPublic = (r) => ({
  id: r.id,
  gpu: r.gpu_type,
  count: r.gpu_count,
  status: r.status,
  providerStatus: r.provider_status || undefined,
  creditsPerHour: r.rate_per_sec ? Number((big(r.rate_per_sec) * 3600n * 10000n) / MICRO) / 10000 : undefined,
  charged: fmtCredits(r.charged_total),
  ssh: r.ssh || undefined,
  jupyter: r.jupyter_url || undefined,
  runningSince: r.running_since ? new Date(r.running_since).toISOString() : undefined,
  stopReason: r.stop_reason || undefined,
  createdAt: new Date(r.created_at).toISOString(),
});
