// Wires config, database, providers and services together. Tests inject fakes through `overrides`.
import { createPublicClient, http, defineChain } from "viem";
import { loadConfig } from "./config.js";
import { createDb } from "./db.js";
import { migrate } from "./migrate.js";
import { seedModels } from "./services/models.js";
import { falClient } from "./providers/fal.js";
import { runpodClient } from "./providers/runpod.js";
import { authService } from "./services/auth.js";
import { outputsService } from "./services/outputs.js";
import { gpusService } from "./services/gpus.js";
import { depositsService } from "./services/deposits.js";
import { x402Service } from "./services/x402.js";
import { serverlessService } from "./services/serverless.js";
import { uploadsService } from "./services/uploads.js";
import { tsraService } from "./services/tsra.js";
import { createAnchor } from "./services/anchor.js";

export async function createContext(overrides = {}) {
  const cfg = overrides.cfg || loadConfig(overrides.env);
  const log = overrides.log || ((m) => console.log(`[${new Date().toISOString()}] ${m}`));
  const db = overrides.db || (await createDb(cfg.DATABASE_URL));
  await migrate(db, log);
  await seedModels(db);
  const fetchImpl = overrides.fetch || fetch;
  const chainClient =
    overrides.chainClient !== undefined
      ? overrides.chainClient
      : cfg.CHAIN_RPC_URL
        ? createPublicClient({
            chain: defineChain({ id: cfg.CHAIN_ID, name: cfg.CHAIN_NAME, nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: { default: { http: [cfg.CHAIN_RPC_URL] } } }),
            transport: http(cfg.CHAIN_RPC_URL),
          })
        : null;
  const fal = overrides.fal || falClient(cfg, fetchImpl);
  const runpod = overrides.runpod || runpodClient(cfg, fetchImpl);
  const ctx = { cfg, db, log, fal, runpod, chainClient, fetch: fetchImpl };
  ctx.auth = authService(ctx);
  ctx.deposits = depositsService(ctx);
  ctx.tsra = tsraService(ctx);
  ctx.deposits.tsra = ctx.tsra;
  ctx.outputs = outputsService(ctx);
  ctx.gpus = gpusService(ctx);
  ctx.x402 = x402Service({ db, cfg, fetchImpl });
  ctx.serverless = serverlessService(ctx);
  ctx.uploads = uploadsService(ctx);
  ctx.anchor = overrides.anchor !== undefined ? overrides.anchor : cfg.anchorEnabled
    ? createAnchor({ db, log, env: { RECEIPTS_CONTRACT: cfg.RECEIPTS_CONTRACT, RECEIPTS_POSTER_KEY: cfg.RECEIPTS_POSTER_KEY, CHAIN_ID: cfg.CHAIN_ID, CHAIN_NAME: cfg.CHAIN_NAME, CHAIN_RPC_URL: cfg.CHAIN_RPC_URL, TREASURY_ADDRESS: cfg.TREASURY_ADDRESS } })
    : null;
  if (ctx.anchor) log(`receipt roots: posting to ${ctx.anchor.address} from poster ${ctx.anchor.poster}`);
  return ctx;
}
