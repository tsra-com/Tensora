// HTTP API (Hono). Mounted under /v1, plus /mcp, /healthz and the static website.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { serveStatic } from "@hono/node-server/serve-static";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AppError, err, fmtCredits, toMicro, big } from "./lib/util.js";
import { parseSshPublicKey } from "./lib/ssh.js";
import * as L from "./services/ledger.js";
import { SESSION_COOKIE } from "./services/auth.js";
import { toPublicModel } from "./services/models.js";
import { stats } from "./services/stats.js";
import { getReceipt, verifyReceipt } from "./services/receipts.js";
import { buildMcpServer } from "./mcp.js";

const parse = (schema, data) => {
  const r = schema.safeParse(data);
  if (!r.success) throw err.badRequest("Invalid request.", r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  return r.data;
};
const json = async (c) => {
  try {
    return await c.req.json();
  } catch {
    return {};
  }
};

/** Simple fixed-window rate limiter (per process). Use a shared store if you run several instances. */
function rateLimiter(limit) {
  const hits = new Map();
  setInterval(() => hits.clear(), 60_000).unref?.();
  return async (c, next) => {
    const k = c.req.header("authorization")?.slice(0, 40) || c.req.header("x-forwarded-for")?.split(",")[0].trim() || c.env?.incoming?.socket?.remoteAddress || "anon";
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    c.header("RateLimit-Limit", String(limit));
    c.header("RateLimit-Remaining", String(Math.max(0, limit - n)));
    if (n > limit) throw new AppError(429, "rate_limited", "Too many requests. Slow down and retry in a minute.");
    await next();
  };
}

export function createApp(ctx) {
  const { db, cfg, auth, outputs, gpus, deposits, x402, log, tsra } = ctx;
  const app = new Hono();

  app.use("*", async (c, next) => {
    const rid = c.req.header("x-request-id") || randomUUID();
    c.set("rid", rid);
    c.header("X-Request-Id", rid);
    await next();
  });
  app.use(
    "/v1/*",
    cors({
      origin: (o) => (cfg.corsOrigins.includes(o) ? o : null),
      credentials: true,
      allowHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "PAYMENT-SIGNATURE", "X-PAYMENT"],
      exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE", "X-Request-Id"],
    }),
  );
  app.use("/v1/*", rateLimiter(cfg.RATE_LIMIT_PER_MIN));
  app.use("/mcp", rateLimiter(cfg.RATE_LIMIT_PER_MIN));

  app.onError((e, c) => {
    const status = e instanceof AppError ? e.status : 500;
    if (status >= 500 && !(e instanceof AppError)) log(`[${c.get("rid")}] ${e.stack || e}`);
    return c.json({ error: { code: e.code || "internal", message: status === 500 && !(e instanceof AppError) ? "Internal error." : e.message, details: e.details }, requestId: c.get("rid") }, status);
  });

  // ---------- who is calling ----------
  async function who(c) {
    const h = c.req.header("authorization");
    if (h?.startsWith("Bearer ")) {
      const k = await auth.readKey(h.slice(7).trim());
      if (!k) throw err.unauthorized("Invalid or revoked API key.");
      return { ...k, via: "key" };
    }
    const tok = getCookie(c, SESSION_COOKIE);
    const s = tok && (await auth.readSession(tok));
    if (!s) throw err.unauthorized();
    return { ...s, apiKeyId: null, via: "session" };
  }
  const sessionOnly = (w) => {
    if (w.via !== "session") throw err.forbidden("This action needs a signed-in wallet session, not an API key.");
  };

  // ---------- health & public ----------
  app.get("/healthz", async (c) => {
    await db.query("SELECT 1");
    return c.json({ ok: true, db: db.kind, time: new Date().toISOString() });
  });

  app.get("/v1/config", (c) =>
    c.json({
      brand: cfg.BRAND_NAME,
      token: cfg.tokenLaunched ? { symbol: cfg.TOKEN_SYMBOL, address: cfg.TOKEN_ADDRESS, launched: true } : { symbol: cfg.TOKEN_SYMBOL, launched: false },
      chain: { id: cfg.CHAIN_ID, name: cfg.CHAIN_NAME, explorer: cfg.CHAIN_EXPLORER_URL, rpcUrl: cfg.PUBLIC_CHAIN_RPC_URL || null, usdc: cfg.USDC_ADDRESS || null, usdcDecimals: cfg.USDC_DECIMALS, treasury: cfg.TREASURY_ADDRESS || null },
      creditPriceUsdc: cfg.CREDIT_PRICE_USDC,
      providers: { models: outputs && ctx.fal.configured, gpus: ctx.runpod.configured, serverless: ctx.runpod.configured, uploads: ctx.fal.configured },
      deposits: cfg.depositsEnabled,
      depositAssets: { usdc: cfg.depositsEnabled, hype: cfg.hypeDepositsEnabled, tsra: cfg.tsraDepositsEnabled, khype: false, ubtc: false },
      tokenPayments: !cfg.tokenLaunched ? "token_not_launched" : cfg.tsraDepositsEnabled ? "live" : "price_source_not_configured",
      perks: cfg.perkTiers.length ? { tiers: cfg.perkTiers, maxDiscountPct: cfg.PERK_MAX_DISCOUNT_PCT } : false,
      receipts: { contract: cfg.RECEIPTS_CONTRACT || null, onchain: Boolean(ctx.anchor) },
      x402: cfg.x402Enabled ? { network: cfg.X402_NETWORK, asset: cfg.X402_ASSET } : false,
    }),
  );

  app.get("/v1/models", async (c) => {
    const { rows } = await db.query("SELECT * FROM models ORDER BY type, list_price");
    return c.json({ models: rows.map((m) => toPublicModel(m, cfg.CREDIT_PRICE_USDC)) });
  });
  app.get("/v1/gpus", async (c) => c.json({ gpus: await gpus.catalog() }));
  app.get("/v1/stats", async (c) => c.json(await stats(db, cfg, tsra)));

  app.get("/v1/token", async (c) => {
    if (!cfg.tokenLaunched) throw err.tokenNotLaunched(cfg.TOKEN_SYMBOL);
    const b = await tsra.burns();
    return c.json({
      symbol: cfg.TOKEN_SYMBOL,
      address: cfg.TOKEN_ADDRESS,
      chainId: cfg.CHAIN_ID,
      decimals: cfg.TOKEN_DECIMALS,
      payments: cfg.tsraDepositsEnabled ? "live" : "price_source_not_configured",
      priceSource: cfg.tsraPriceConfigured ? { kind: cfg.TSRA_PRICE_KIND, pool: cfg.TSRA_PRICE_POOL, quote: cfg.TSRA_PRICE_QUOTE, haircut: cfg.TSRA_PRICE_HAIRCUT, twapMinutes: cfg.TSRA_TWAP_MINUTES, minPoolUsd: cfg.TSRA_MIN_POOL_USD } : null,
      burns: { burned: b.burned, pending: b.pending, burnAddress: b.burnAddress },
      perks: cfg.perkTiers.length ? { tiers: cfg.perkTiers, maxDiscountPct: cfg.PERK_MAX_DISCOUNT_PCT } : null,
      earn: "not_available",
    });
  });
  // The price a $TSRA deposit would be credited at right now (min(spot, TWAP) minus the haircut), or why not.
  app.get("/v1/token/price", async (c) => {
    if (!cfg.tokenLaunched) throw err.tokenNotLaunched(cfg.TOKEN_SYMBOL);
    try {
      const q = await tsra.quote();
      return c.json({ ok: true, ...q, creditPriceUsdc: cfg.CREDIT_PRICE_USDC });
    } catch (e) {
      if (e instanceof AppError && e.status === 503) return c.json({ ok: false, code: e.code, message: e.message, ...(e.details || {}) });
      throw e;
    }
  });
  app.get("/v1/token/burns", async (c) => {
    if (!cfg.tokenLaunched) throw err.tokenNotLaunched(cfg.TOKEN_SYMBOL);
    return c.json(await tsra.burns());
  });
  app.all("/v1/token/earn", () => {
    if (!cfg.tokenLaunched) throw err.tokenNotLaunched(cfg.TOKEN_SYMBOL);
    throw new AppError(501, "not_implemented", "Earn is not available.");
  });
  app.post("/v1/deposits/token", async (c) => {
    const w = await who(c);
    if (!cfg.tokenLaunched) throw err.tokenNotLaunched(cfg.TOKEN_SYMBOL);
    const b = parse(z.object({ txHash: z.string() }), await json(c));
    return c.json(await deposits.claim(w.uid, w.address, b.txHash, "tsra"), 201);
  });

  app.get("/v1/receipts/:id", async (c) => {
    const r = await getReceipt(db, c.req.param("id"));
    if (!r) throw err.notFound("Receipt not found.");
    return c.json({ id: r.id, kind: r.kind, body: r.body, leaf: r.leaf, hour: new Date(r.hour).toISOString(), root: r.root || null, proof: r.proof || null, chainTx: r.chain_tx || null, sealed: Boolean(r.root) });
  });
  app.post("/v1/receipts/verify", async (c) => {
    const b = parse(z.object({ id: z.string().optional(), body: z.any().optional(), leaf: z.string().optional(), proof: z.array(z.string()).optional(), root: z.string().optional() }), await json(c));
    if (b.id) {
      const r = await getReceipt(db, b.id);
      if (!r) throw err.notFound("Receipt not found.");
      return c.json({ id: r.id, ...verifyReceipt({ body: r.body, leaf: r.leaf, proof: r.proof, root: r.root }), root: r.root || null });
    }
    return c.json(verifyReceipt(b));
  });

  // ---------- auth ----------
  app.get("/v1/auth/nonce", async (c) => c.json(await auth.nonce(c.req.query("address") || undefined)));
  app.post("/v1/auth/verify", async (c) => {
    const b = parse(z.object({ message: z.string().min(20).max(4000), signature: z.string().regex(/^0x[0-9a-fA-F]+$/) }), await json(c));
    const { user, token } = await auth.verify(b.message, b.signature);
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true, secure: cfg.PUBLIC_URL.startsWith("https://"), sameSite: "Lax", path: "/", maxAge: cfg.SESSION_TTL_HOURS * 3600,
    });
    return c.json({ user: { id: String(user.id), address: user.address } });
  });
  app.post("/v1/auth/logout", (c) => {
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });
  app.get("/v1/me", async (c) => {
    const w = await who(c);
    const { rows } = await db.query("SELECT id, address, settings, created_at FROM users WHERE id=$1", [w.uid]);
    const bal = await L.balanceOf(db, L.acct.user(w.uid));
    const hold = await L.balanceOf(db, L.acct.hold(w.uid));
    const perks = await tsra.perksFor(w.uid);
    return c.json({
      id: String(rows[0].id), address: rows[0].address, settings: rows[0].settings, credits: fmtCredits(bal), reserved: fmtCredits(hold),
      admin: cfg.admins.includes(String(rows[0].address).toLowerCase()), via: w.via,
      tsraBalance: perks.balance, tier: perks.tier, perks,
    });
  });
  app.patch("/v1/settings", async (c) => {
    const w = await who(c);
    sessionOnly(w);
    const b = parse(z.object({ routing: z.enum(["cheapest", "fastest", "secure"]).optional(), notifications: z.record(z.boolean()).optional() }).strict(), await json(c));
    const { rows } = await db.query("UPDATE users SET settings = settings || $2::jsonb WHERE id=$1 RETURNING settings", [w.uid, JSON.stringify(b)]);
    return c.json({ settings: rows[0].settings });
  });

  // ---------- balance & activity ----------
  app.get("/v1/balance", async (c) => {
    const w = await who(c);
    return c.json({ credits: fmtCredits(await L.balanceOf(db, L.acct.user(w.uid))), reserved: fmtCredits(await L.balanceOf(db, L.acct.hold(w.uid))) });
  });
  app.get("/v1/activity", async (c) => {
    const w = await who(c);
    const { rows } = await db.query(
      `SELECT t.id, t.kind, t.meta, t.created_at, COALESCE(SUM(e.amount) FILTER (WHERE e.account=$2),0) AS delta
       FROM ledger_txns t JOIN ledger_entries e ON e.txn_id=t.id WHERE t.user_id=$1 GROUP BY t.id ORDER BY t.created_at DESC LIMIT 100`,
      [w.uid, L.acct.user(w.uid)],
    );
    return c.json({ activity: rows.map((r) => ({ id: String(r.id), kind: r.kind, credits: fmtCredits(big(r.delta)), meta: r.meta, at: new Date(r.created_at).toISOString() })) });
  });

  // ---------- API keys (agents) ----------
  app.get("/v1/api-keys", async (c) => {
    const w = await who(c);
    const { rows } = await db.query("SELECT id, name, prefix, daily_cap, total_cap, killed, created_at, last_used_at FROM api_keys WHERE user_id=$1 AND revoked_at IS NULL ORDER BY id DESC", [w.uid]);
    return c.json({ keys: rows.map(pubKey) });
  });
  const capSchema = z.union([z.number().nonnegative(), z.string().regex(/^\d+(\.\d+)?$/), z.null()]).optional();
  app.post("/v1/api-keys", async (c) => {
    const w = await who(c);
    sessionOnly(w);
    const b = parse(z.object({ name: z.string().trim().min(1).max(60), dailyCap: capSchema, totalCap: capSchema }), await json(c));
    const k = await auth.createKey(w.uid, { name: b.name, dailyCap: b.dailyCap == null ? null : toMicro(b.dailyCap), totalCap: b.totalCap == null ? null : toMicro(b.totalCap) });
    return c.json({ ...pubKey(k), key: k.key, warning: "Store this key now. It is shown only once." }, 201);
  });
  app.patch("/v1/api-keys/:id", async (c) => {
    const w = await who(c);
    sessionOnly(w);
    const b = parse(z.object({ dailyCap: capSchema, totalCap: capSchema, killed: z.boolean().optional(), name: z.string().trim().min(1).max(60).optional() }), await json(c));
    const sets = [];
    const vals = [c.req.param("id"), w.uid];
    const add = (col, v) => {
      vals.push(v);
      sets.push(`${col}=$${vals.length}`);
    };
    if (b.name !== undefined) add("name", b.name);
    if (b.killed !== undefined) add("killed", b.killed);
    if (b.dailyCap !== undefined) add("daily_cap", b.dailyCap === null ? null : toMicro(b.dailyCap).toString());
    if (b.totalCap !== undefined) add("total_cap", b.totalCap === null ? null : toMicro(b.totalCap).toString());
    if (!sets.length) throw err.badRequest("Nothing to update.");
    const { rows } = await db.query(`UPDATE api_keys SET ${sets.join(", ")} WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id, name, prefix, daily_cap, total_cap, killed, created_at, last_used_at`, vals);
    if (!rows[0]) throw err.notFound("API key not found.");
    return c.json(pubKey(rows[0]));
  });
  app.delete("/v1/api-keys/:id", async (c) => {
    const w = await who(c);
    sessionOnly(w);
    const r = await db.query("UPDATE api_keys SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL RETURNING id", [c.req.param("id"), w.uid]);
    if (!r.rows.length) throw err.notFound("API key not found.");
    return c.json({ ok: true });
  });

  // ---------- SSH keys ----------
  app.get("/v1/ssh-keys", async (c) => {
    const w = await who(c);
    const { rows } = await db.query("SELECT id, name, fingerprint, public_key, created_at FROM ssh_keys WHERE user_id=$1 ORDER BY id DESC", [w.uid]);
    return c.json({ keys: rows.map((r) => ({ id: String(r.id), name: r.name, fingerprint: r.fingerprint, type: r.public_key.split(" ")[0], createdAt: new Date(r.created_at).toISOString() })) });
  });
  app.post("/v1/ssh-keys", async (c) => {
    const w = await who(c);
    const b = parse(z.object({ name: z.string().trim().min(1).max(60), publicKey: z.string().max(5000) }), await json(c));
    const k = parseSshPublicKey(b.publicKey);
    const r = await db.query(
      "INSERT INTO ssh_keys(user_id, name, public_key, fingerprint) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, fingerprint) DO NOTHING RETURNING id, created_at",
      [w.uid, b.name, k.publicKey, k.fingerprint],
    );
    if (!r.rows.length) throw err.conflict("This key is already on your account.");
    return c.json({ id: String(r.rows[0].id), name: b.name, fingerprint: k.fingerprint, type: k.type }, 201);
  });
  app.delete("/v1/ssh-keys/:id", async (c) => {
    const w = await who(c);
    const r = await db.query("DELETE FROM ssh_keys WHERE id=$1 AND user_id=$2 RETURNING id", [c.req.param("id"), w.uid]);
    if (!r.rows.length) throw err.notFound("SSH key not found.");
    return c.json({ ok: true });
  });

  // ---------- deposits & refunds ----------
  app.get("/v1/deposits/info", (c) => c.json(deposits.info()));
  // Indicative HYPE quote (Hyperliquid mid minus the haircut). The price actually used is fetched again at claim time.
  app.get("/v1/deposits/hype-price", async (c) => {
    if (!cfg.hypeDepositsEnabled) throw new AppError(503, "deposits_not_configured", "HYPE deposits are not configured yet.");
    const mid = await deposits.hypePrice();
    return c.json({ mid, haircut: cfg.HYPE_PRICE_HAIRCUT, priceUsd: +(mid * (1 - cfg.HYPE_PRICE_HAIRCUT)).toFixed(6), creditPriceUsdc: cfg.CREDIT_PRICE_USDC });
  });
  app.get("/v1/deposits", async (c) => c.json({ deposits: await deposits.list((await who(c)).uid) }));
  app.post("/v1/deposits", async (c) => {
    const w = await who(c);
    const b = parse(z.object({ txHash: z.string(), asset: z.enum(["usdc", "hype", "tsra", "khype", "ubtc"]).default("usdc") }), await json(c));
    return c.json(await deposits.claim(w.uid, w.address, b.txHash, b.asset), 201);
  });
  app.post("/v1/refunds", async (c) => {
    const w = await who(c);
    sessionOnly(w);
    const b = parse(z.object({ credits: z.union([z.number().positive(), z.string()]) }), await json(c));
    return c.json(await deposits.requestRefund(w.uid, w.address, toMicro(b.credits)), 201);
  });
  app.get("/v1/refunds", async (c) => {
    const w = await who(c);
    const { rows } = await db.query("SELECT id, credits, usdc_amount, status, payout_tx, created_at FROM withdrawals WHERE user_id=$1 ORDER BY id DESC", [w.uid]);
    return c.json({ refunds: rows.map((r) => ({ id: String(r.id), credits: fmtCredits(r.credits), usdc: Number(r.usdc_amount), status: r.status, payoutTx: r.payout_tx, createdAt: new Date(r.created_at).toISOString() })) });
  });

  // ---------- outputs ----------
  const outputBody = z.object({
    model: z.string().min(1).max(64),
    prompt: z.string().max(2000).optional(),
    text: z.string().max(5000).optional(),
    image_url: z.string().url().optional(),
    image_size: z.string().max(40).optional(),
    duration: z.number().int().min(5).max(15).optional(),
    num_images: z.number().int().min(1).max(4).optional(),
  });
  app.post("/v1/outputs/quote", async (c) => {
    const { model, ...params } = parse(outputBody, await json(c));
    const q = await outputs.quote(model, params);
    return c.json({ model, units: q.units, credits: fmtCredits(q.price) });
  });
  app.post("/v1/outputs", async (c) => {
    const w = await who(c);
    const { model, ...params } = parse(outputBody, await json(c));
    const o = await outputs.create({ uid: w.uid, apiKeyId: w.apiKeyId, modelId: model, params, idempotencyKey: c.req.header("idempotency-key") });
    return c.json(o, 202);
  });

  // ---------- uploads (images for 3D) ----------
  // Body: the raw image bytes (PNG, JPEG or WebP), up to UPLOAD_MAX_MB. Read with a hard cap so an
  // oversized or chunked body is cut off early instead of being buffered.
  async function readCapped(c, max) {
    const len = Number(c.req.header("content-length") || 0);
    if (len > max) throw new AppError(413, "too_large", `Images are limited to ${cfg.UPLOAD_MAX_MB} MB.`);
    const reader = c.req.raw.body?.getReader();
    if (!reader) return Buffer.alloc(0);
    const parts = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > max) {
        await reader.cancel().catch(() => {});
        throw new AppError(413, "too_large", `Images are limited to ${cfg.UPLOAD_MAX_MB} MB.`);
      }
      parts.push(value);
    }
    return Buffer.concat(parts.map((p) => Buffer.from(p)));
  }
  app.post("/v1/uploads", async (c) => {
    const w = await who(c);
    if (!ctx.fal.configured) throw err.providerNotConfigured("fal.ai");
    const buf = await readCapped(c, ctx.uploads.maxBytes);
    return c.json(await ctx.uploads.create(w.uid, buf), 201);
  });
  app.get("/v1/uploads", async (c) => c.json({ uploads: await ctx.uploads.list((await who(c)).uid) }));
  app.get("/v1/outputs", async (c) => c.json({ outputs: await outputs.list((await who(c)).uid) }));
  app.get("/v1/outputs/:id", async (c) => c.json(await outputs.get((await who(c)).uid, c.req.param("id"))));

  // x402: pay-per-request without an account.
  app.post("/v1/x402/outputs", async (c) => {
    const { model, ...params } = parse(outputBody, await json(c));
    const q = await outputs.quote(model, params);
    const r = await x402.charge({
      headerValue: c.req.header("payment-signature") || c.req.header("x-payment"),
      micro: q.price,
      resourceUrl: `${cfg.PUBLIC_URL.replace(/\/$/, "")}/v1/x402/outputs`,
      description: `${q.model.name} output`,
    });
    for (const [k, v] of Object.entries(r.headers)) c.header(k, v);
    if (!r.paid) return c.json(r.body, 402);
    const o = await outputs.create({ uid: r.uid, apiKeyId: null, modelId: model, params });
    return c.json({ ...o, payer: r.payer, settlement: r.settlement }, 202);
  });

  app.post("/v1/webhooks/fal/:secret", async (c) => {
    if (!cfg.FAL_WEBHOOK_SECRET || c.req.param("secret") !== cfg.FAL_WEBHOOK_SECRET) throw err.notFound();
    const b = await json(c);
    if (typeof b.request_id === "string") outputs.onWebhook(b.request_id).catch((e) => log(`fal webhook: ${e.message}`));
    return c.json({ ok: true });
  });

  // ---------- GPU instances ----------
  // ---------- serverless (Runpod Serverless) ----------
  const slCreate = z.object({
    name: z.string().max(60).optional(),
    source: z.enum(["image", "huggingface"]),
    image: z.string().max(200).optional(),
    model: z.string().max(200).optional(),
    gpuPool: z.string().min(1).max(40),
    workersMax: z.number().int().min(1).max(10).optional(),
    idleTimeout: z.number().int().min(5).max(600).optional(),
  });
  app.get("/v1/serverless/pools", async (c) => {
    await who(c);
    return c.json({ pools: (await ctx.serverless.pools()).map(({ _usd, ...p }) => p) });
  });
  app.get("/v1/serverless", async (c) => c.json({ endpoints: await ctx.serverless.list((await who(c)).uid) }));
  app.post("/v1/serverless", async (c) => {
    const w = await who(c);
    return c.json(await ctx.serverless.create(w.uid, parse(slCreate, await json(c))), 201);
  });
  app.get("/v1/serverless/:id", async (c) => c.json(await ctx.serverless.get((await who(c)).uid, c.req.param("id"))));
  app.delete("/v1/serverless/:id", async (c) => c.json(await ctx.serverless.remove((await who(c)).uid, c.req.param("id"))));
  app.get("/v1/serverless/:id/jobs", async (c) => c.json({ jobs: await ctx.serverless.jobs((await who(c)).uid, c.req.param("id")) }));
  const slInput = z.object({ input: z.record(z.any()) });
  app.post("/v1/serverless/:id/run", async (c) => {
    const w = await who(c);
    return c.json(await ctx.serverless.invoke(w.uid, w.apiKeyId, c.req.param("id"), parse(slInput, await json(c)).input), 202);
  });
  app.post("/v1/serverless/:id/runsync", async (c) => {
    const w = await who(c);
    return c.json(await ctx.serverless.invoke(w.uid, w.apiKeyId, c.req.param("id"), parse(slInput, await json(c)).input, { sync: true }));
  });
  app.get("/v1/serverless/jobs/:job", async (c) => c.json(await ctx.serverless.job((await who(c)).uid, c.req.param("job"))));
  app.post("/v1/serverless/jobs/:job/cancel", async (c) => c.json(await ctx.serverless.cancel((await who(c)).uid, c.req.param("job"))));

  app.get("/v1/instances", async (c) => c.json({ instances: await gpus.list((await who(c)).uid) }));
  app.post("/v1/instances", async (c) => {
    const w = await who(c);
    const b = parse(z.object({ gpu: z.string().min(1).max(80), count: z.number().int().min(1).max(8).optional(), image: z.string().max(200).optional(), diskGb: z.number().int().min(10).max(500).optional(), name: z.string().max(60).optional() }), await json(c));
    return c.json(await gpus.rent({ uid: w.uid, apiKeyId: w.apiKeyId, gpuId: b.gpu, count: b.count || 1, image: b.image, diskGb: b.diskGb, name: b.name }), 201);
  });
  app.get("/v1/instances/:id", async (c) => c.json(await gpus.get((await who(c)).uid, c.req.param("id"))));
  app.post("/v1/instances/:id/stop", async (c) => c.json(await gpus.stop((await who(c)).uid, c.req.param("id"))));
  app.post("/v1/instances/:id/start", async (c) => c.json(await gpus.start((await who(c)).uid, c.req.param("id"))));
  app.post("/v1/instances/:id/terminate", async (c) => c.json(await gpus.terminate((await who(c)).uid, c.req.param("id"))));

  // ---------- admin ----------
  const admin = async (c) => {
    const w = await who(c);
    sessionOnly(w);
    if (!cfg.admins.includes(String(w.address).toLowerCase())) throw err.forbidden("Admins only.");
    return w;
  };
  app.get("/v1/admin/withdrawals", async (c) => {
    await admin(c);
    const { rows } = await db.query("SELECT w.*, u.address FROM withdrawals w JOIN users u ON u.id=w.user_id ORDER BY w.status='pending' DESC, w.id DESC LIMIT 200");
    return c.json({ withdrawals: rows.map((r) => ({ id: String(r.id), address: r.address, toAddress: r.to_address, credits: fmtCredits(r.credits), usdc: Number(r.usdc_amount), status: r.status, payoutTx: r.payout_tx, createdAt: new Date(r.created_at).toISOString() })) });
  });
  app.post("/v1/admin/withdrawals/:id", async (c) => {
    await admin(c);
    const b = parse(z.object({ status: z.enum(["paid", "rejected"]), payoutTx: z.string().regex(/^0x[0-9a-fA-F]{64}$/).optional(), note: z.string().max(300).optional() }), await json(c));
    if (b.status === "paid" && !b.payoutTx) throw err.badRequest("payoutTx is required when marking paid.");
    return c.json(await deposits.resolveWithdrawal(c.req.param("id"), b));
  });

  // $TSRA burns: the server holds no keys. An admin sends the pending amount from the treasury to the burn
  // address with their wallet, then posts the transaction hash here; the server verifies it onchain.
  app.get("/v1/admin/burns", async (c) => {
    await admin(c);
    return c.json(await tsra.adminBurns());
  });
  app.post("/v1/admin/burns/run", async (c) => {
    await admin(c);
    return c.json({ batch: await db.withLock(70_006, () => tsra.attribute()) });
  });
  app.post("/v1/admin/burns", async (c) => {
    await admin(c);
    const b = parse(z.object({ txHash: z.string() }), await json(c));
    return c.json(await tsra.confirmBurn(b.txHash), 201);
  });

  // ---------- MCP (streamable HTTP, stateless) ----------
  app.all("/mcp", async (c) => {
    const h = c.req.header("authorization");
    const k = h?.startsWith("Bearer ") ? await auth.readKey(h.slice(7).trim()) : null;
    if (!k) return c.json({ jsonrpc: "2.0", error: { code: -32001, message: "Send an API key: Authorization: Bearer tsra_live_..." }, id: null }, 401);
    const server = buildMcpServer(ctx, { uid: k.uid, apiKeyId: k.apiKeyId });
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    return transport.handleRequest(c.req.raw);
  });

  // ---------- static website ----------
  const root = cfg.STATIC_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "web");
  app.use("/server/*", (c) => c.notFound());
  app.use("*", async (c, next) => {
    if (/(^|\/)\./.test(c.req.path)) return c.notFound(); // no dotfiles
    return next();
  });
  app.use("*", serveStatic({ root: path.relative(process.cwd(), root) || "." }));
  app.notFound(async (c) => {
    if (c.req.path.startsWith("/v1/")) return c.json({ error: { code: "not_found", message: "Unknown endpoint." }, requestId: c.get("rid") }, 404);
    try {
      const { readFile } = await import("node:fs/promises");
      return c.html(await readFile(path.join(root, "404.html"), "utf8"), 404);
    } catch {
      return c.text("Not found", 404);
    }
  });
  return app;
}

const pubKey = (r) => ({
  id: String(r.id),
  name: r.name,
  prefix: r.prefix,
  dailyCap: r.daily_cap == null ? null : fmtCredits(r.daily_cap),
  totalCap: r.total_cap == null ? null : fmtCredits(r.total_cap),
  killed: r.killed,
  createdAt: new Date(r.created_at).toISOString(),
  lastUsedAt: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
});
