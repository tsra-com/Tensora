// Entry point: node src/index.js
import { serve } from "@hono/node-server";
import { createContext } from "./context.js";
import { createApp } from "./app.js";
import { startJobs } from "./jobs.js";

const ctx = await createContext();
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
