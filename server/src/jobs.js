// In-process background jobs. Each job takes a Postgres advisory lock, so running several
// app instances is safe: only one instance runs a given job at a time.
import { sealHours } from "./services/receipts.js";

const LOCKS = { outputs: 70_001, gpus: 70_002, receipts: 70_003, serverless: 70_004, tsraPrice: 70_005, tsraBurns: 70_006 };

export function startJobs(ctx) {
  const { db, log } = ctx;
  const timers = [];
  const every = (ms, name, fn) => {
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try {
        await db.withLock(LOCKS[name], fn);
      } catch (e) {
        log(`job ${name} failed: ${e.message}`);
      } finally {
        busy = false;
      }
    };
    timers.push(setInterval(run, ms));
    setTimeout(run, 2_000);
  };
  if (ctx.fal.configured) every(5_000, "outputs", () => ctx.outputs.pollOpen());
  if (ctx.runpod.configured) every(60_000, "gpus", () => ctx.gpus.tick());
  if (ctx.runpod.configured) every(10_000, "serverless", () => ctx.serverless.pollOpen());
  if (ctx.cfg.tsraPriceConfigured && ctx.chainClient) every(60_000, "tsraPrice", () => ctx.tsra.sample());
  if (ctx.cfg.tokenLaunched) every(60 * 60_000, "tsraBurns", () => ctx.tsra.attribute());
  every(5 * 60_000, "receipts", async () => {
    await sealHours(db, { log });
    // Post sealed roots onchain. A failure (RPC down, no gas) is logged and retried on the next run.
    if (ctx.anchor) await ctx.anchor.postPending();
  });
  return () => timers.forEach(clearInterval);
}
