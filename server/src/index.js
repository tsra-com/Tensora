// Entry point: node src/index.js
import { serve } from "@hono/node-server";
import { createContext } from "./context.js";
import { createApp } from "./app.js";
import { startJobs } from "./jobs.js";

// A failed background promise should be logged, not take the whole API down.
process.on("unhandledRejection", (err) => console.error("[unhandledRejection]", err instanceof Error ? err.stack : err));

// Hosted private networks (e.g. Railway) can need a few seconds before the database answers, so retry the
// first connection + migrations instead of crashing on the first ECONNREFUSED / ENOTFOUND.
async function connectWithRetry(attempts = 10, delayMs = 3000) {
  for (let i = 1; ; i++) {
    try {
      return await createContext();
    } catch (err) {
      const config = /configuration|required|must be/i.test(err.message);
      if (config || i >= attempts) throw err;
      console.error(`[startup] database not ready (${err.message}); retry ${i}/${attempts - 1} in ${delayMs / 1000}s`);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
}

const ctx = await connectWithRetry();
const app = createApp(ctx);
const stopJobs = ctx.cfg.JOBS_ENABLED ? startJobs(ctx) : () => {};

const server = serve({ fetch: app.fetch, port: ctx.cfg.PORT }, (i) => {
  ctx.log(`${ctx.cfg.BRAND_NAME} API on http://localhost:${i.port} (db: ${ctx.db.kind}, fal: ${ctx.fal.configured ? "on" : "off"}, runpod: ${ctx.runpod.configured ? "on" : "off"}, x402: ${ctx.cfg.x402Enabled ? "on" : "off"}, token: ${ctx.cfg.tokenLaunched ? "launched" : "not launched"})`);
});

const shutdown = async () => {
  ctx.log("shutting down");
  stopJobs();
  server.close();
  await ctx.db.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
