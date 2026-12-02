// $TSRA: pool pricing, token deposits, FIFO burn accounting, burn verification and holder perks.
// The chain is a fake viem client (mock RPC); the HYPE price comes from a mocked Hyperliquid endpoint.
import { describe, it, expect, beforeAll } from "vitest";
import { encodeEventTopics, encodeAbiParameters, erc20Abi, getAddress } from "viem";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { setup, login, fund, fakeFetch } from "./helpers.js";
import { parsePerkTiers } from "../src/config.js";
import { fromSqrtPrice } from "../src/services/tsra.js";
import * as L from "../src/services/ledger.js";
import { toMicro } from "../src/lib/util.js";

const TOKEN = "0x40B64599c11e749c5Cef575e27267f1570b57Ffd";
const POOL = "0x53d4c55ffc122c711e6e3e3c2b39edae25a391bbf959c1ff8d289f81f21ba053";
const TREASURY = "0x1111111111111111111111111111111111111111";
const DEAD = "0x000000000000000000000000000000000000dEaD";
const OTHER = "0x2222222222222222222222222222222222222222";
const E18 = 10n ** 18n;
const Q96 = 2n ** 96n;
const h = (n) => "0x" + String(n).padStart(64, "0");

/**
 * Fake chain. Pool: 9,000,000 TSRA per HYPE (sqrtPrice = 3000 * 2^96), L = 3e23
 * -> 100 HYPE + 900M TSRA in range. With HYPE at $60: TSRA = $0.0000066667, liquidity ~ $12,000.
 */
function fakeChain() {
  const receipts = new Map();
  const balances = new Map();
  const burnLogs = [];
  const st = { sqrt: 3000n * Q96, liquidity: 3n * 10n ** 23n, head: 1000n, fail: false, reads: 0 };
  return {
    st, receipts, balances, burnLogs,
    async getTransactionReceipt({ hash }) {
      const r = receipts.get(hash);
      if (!r) throw new Error("not found");
      return r;
    },
    async getBlockNumber() {
      return st.head;
    },
    async readContract({ functionName, args }) {
      st.reads++;
      if (st.fail) throw new Error("rpc down");
      if (functionName === "getSlot0") {
        expect(args[0]).toBe(POOL);
        return [st.sqrt, -159000, 0, 8388608];
      }
      if (functionName === "getLiquidity") return st.liquidity;
      if (functionName === "balanceOf") return balances.get(args[0].toLowerCase()) ?? 0n;
      throw new Error(`unexpected ${functionName}`);
    },
    async getLogs({ args }) {
      expect(getAddress(args.to)).toBe(DEAD);
      return burnLogs;
    },
    transfer(hash, { from, to, value, block = 990n, token = TOKEN, status = "success" }) {
      const topics = encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } });
      receipts.set(hash, {
        status,
        blockNumber: block,
        logs: [{ address: token, topics, data: encodeAbiParameters([{ type: "uint256" }], [value]), logIndex: 2, blockNumber: block, transactionHash: hash }],
      });
    },
  };
}
const hyperliquid = (state) => fakeFetch([["POST", /hyperliquid/, () => ({ body: { HYPE: String(state.hype) } })]]);

describe("$TSRA price source", () => {
  it("reads price and in-range liquidity from sqrtPriceX96", () => {
    const r = fromSqrtPrice(3000n * Q96, 3n * 10n ** 23n, 18, 18);
    expect(r.p1per0).toBeCloseTo(9_000_000, 3);
    expect(r.amount0).toBeCloseTo(100, 6);
    expect(r.amount1).toBeCloseTo(900_000_000, 0);
  });

  it("parses PERK_TIERS and caps discounts", () => {
    expect(parsePerkTiers("")).toEqual([]);
    const t = parsePerkTiers('[{"name":"B","min":"100000","discountPct":90},{"name":"A","min":"1000","discountPct":5,"freeImagesPerDay":2}]', 25);
    expect(t.map((x) => x.name)).toEqual(["A", "B"]);
    expect(t[1].discountPct).toBe(25);
    expect(() => parsePerkTiers("{oops")).toThrow(/PERK_TIERS/);
    expect(() => parsePerkTiers('[{"name":"x"}]')).toThrow(/PERK_TIERS/);
  });

  it("says the price source is not configured when TSRA_PRICE_POOL is empty", async () => {
    const t = await setup({ env: { TOKEN_ADDRESS: TOKEN, TREASURY_ADDRESS: TREASURY }, chainClient: fakeChain() });
    const cfgJson = await (await t.req("/v1/config")).json();
    expect(cfgJson.depositAssets.tsra).toBe(false);
    expect(cfgJson.tokenPayments).toBe("price_source_not_configured");
    const p = await (await t.req("/v1/token/price")).json();
    expect(p).toMatchObject({ ok: false, code: "price_source_not_configured" });
    const u = await login(t);
    const r = await t.req("/v1/deposits", { method: "POST", cookie: u.cookie, body: { txHash: h(1), asset: "tsra" } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("price_source_not_configured");
  });
});

describe("$TSRA deposits, burns and perks", () => {
  let t, chain, px, user, admin, adminPk;
  beforeAll(async () => {
    chain = fakeChain();
    px = { hype: 60 };
    adminPk = generatePrivateKey();
    t = await setup({
      env: {
        TOKEN_ADDRESS: TOKEN, TREASURY_ADDRESS: TREASURY, MIN_CONFIRMATIONS: "3", TSRA_PRICE_POOL: POOL, TSRA_TWAP_MIN_SAMPLES: "5",
        ADMIN_ADDRESSES: privateKeyToAccount(adminPk).address, FAL_KEY: "test-fal-key",
        PERK_TIERS: JSON.stringify([{ name: "Holder", min: "1000", discountPct: 10, freeImagesPerDay: 1 }, { name: "Whale", min: "1000000", discountPct: 60 }]),
      },
      chainClient: chain,
      fetch: async (url, init) => {
        if (/hyperliquid/.test(String(url))) return hyperliquid(px)(url, init);
        if (/queue\.fal\.run/.test(String(url))) {
          if ((init.method || "GET") === "POST") return new Response(JSON.stringify({ request_id: "r1", status_url: "https://queue.fal.run/x/requests/r1/status", response_url: "https://queue.fal.run/x/requests/r1" }), { status: 200 });
          return new Response(JSON.stringify({ status: "IN_PROGRESS" }), { status: 200 });
        }
        return new Response("{}", { status: 599 });
      },
    });
    user = await login(t);
    admin = await login(t, adminPk);
  });

  it("reads the live pool price in USD (HYPE quote via Hyperliquid)", async () => {
    const r = await t.ctx.tsra.readPool();
    expect(r.priceUsd).toBeCloseTo(60 / 9_000_000, 12);
    expect(r.liquidityUsd).toBeCloseTo(12_000, 0);
  });

  it("refuses deposits until enough TWAP samples exist", async () => {
    chain.transfer(h(10), { from: user.account.address, to: TREASURY, value: 1_000_000n * E18 });
    const r = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(10), asset: "tsra" } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("price_warming_up");
  });

  it("refuses when pool liquidity is below TSRA_MIN_POOL_USD", async () => {
    for (let i = 0; i < 5; i++) await t.ctx.tsra.sample();
    const saved = chain.st.liquidity;
    chain.st.liquidity = saved / 10n; // ~ $1,200
    const p = await (await t.req("/v1/token/price")).json();
    expect(p).toMatchObject({ ok: false, code: "price_unsafe" });
    const r = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(10), asset: "tsra" } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("price_unsafe");
    chain.st.liquidity = saved;
  });

  it("credits a $TSRA transfer at min(spot, TWAP) minus 5% and records a lot", async () => {
    // A pump: spot doubles, but the 30-minute average holds, so the lower TWAP is used.
    chain.st.sqrt = (3000n * Q96 * 1000n) / 1414n; // TSRA price x ~2
    const p = await (await t.req("/v1/token/price")).json();
    expect(p.ok).toBe(true);
    expect(p.spotUsd).toBeGreaterThan(p.twapUsd);
    expect(p.priceUsd).toBeCloseTo((60 / 9_000_000) * 0.95, 12);

    const res = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(10), asset: "tsra" } });
    expect(res.status).toBe(201);
    const b = await res.json();
    // 1,000,000 TSRA x $0.0000063333 = $6.3333 -> / 0.70 = 9.0476 credits
    expect(b.asset).toBe("tsra");
    expect(b.credited).toBe("9.0476");
    expect(b.usd).toBeCloseTo(6.3333, 3);
    expect(b.receipt).toMatch(/^rcp_/);
    chain.st.sqrt = 3000n * Q96;

    const lots = await t.db.query("SELECT credits_total, credits_left, tsra_raw FROM tsra_lots");
    expect(lots.rows).toHaveLength(1);
    expect(String(lots.rows[0].tsra_raw)).toBe((1_000_000n * E18).toString());
    const dep = (await (await t.req("/v1/deposits", { cookie: user.cookie })).json()).deposits[0];
    expect(dep).toMatchObject({ asset: "tsra", amount: 1_000_000 });
    expect(dep.priceUsd).toBeCloseTo((60 / 9_000_000) * 0.95, 12);
    const rc = await (await t.req(`/v1/receipts/${b.receipt}`)).json();
    expect(rc.body).toMatchObject({ asset: "TSRA", tsra: "1000000", haircut: 0.05 });
  });

  it("applies the USDC rules: no double credit, no other token, no other sender, confirmations", async () => {
    expect((await t.req("/v1/deposits/token", { method: "POST", cookie: user.cookie, body: { txHash: h(10) } })).status).toBe(409);
    chain.transfer(h(11), { from: user.account.address, to: TREASURY, value: 1_000_000n * E18, token: OTHER });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(11), asset: "tsra" } })).status).toBe(400);
    chain.transfer(h(12), { from: OTHER, to: TREASURY, value: 1_000_000n * E18 });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(12), asset: "tsra" } })).status).toBe(400);
    chain.transfer(h(13), { from: user.account.address, to: TREASURY, value: 1_000_000n * E18, block: 999n });
    const r = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(13), asset: "tsra" } });
    expect((await r.json()).error.code).toBe("not_confirmed");
    chain.transfer(h(14), { from: user.account.address, to: TREASURY, value: 10_000n * E18 }); // $0.06
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(14), asset: "tsra" } })).status).toBe(400);
  });

  const spend = (uid, credits, key) => t.db.tx((q) => L.charge(q, { uid, amount: toMicro(credits), key }));

  it("attributes spending to $TSRA lots first (FIFO) and queues a burn batch", async () => {
    await fund(t, user.uid, "100"); // credits not bought with TSRA
    await spend(user.uid, "4", "test:spend:1");
    const b1 = await t.ctx.tsra.attribute();
    // 4 / 9.0476 of 1,000,000 TSRA
    const lot = (await t.db.query("SELECT credits_total FROM tsra_lots")).rows[0];
    const expected = (1_000_000n * E18 * 4_000_000n) / BigInt(lot.credits_total);
    expect(b1.tsraRaw.toString()).toBe(expected.toString());
    expect(await t.ctx.tsra.attribute()).toBeNull(); // nothing new

    await spend(user.uid, "20", "test:spend:2"); // more than the lot has left: only the rest is TSRA-backed
    const b2 = await t.ctx.tsra.attribute();
    expect((BigInt(b1.tsraRaw) + BigInt(b2.tsraRaw)) / E18).toBe(999_999n); // rounding down, never more than received
    const left = await t.db.query("SELECT credits_left FROM tsra_lots");
    expect(String(left.rows[0].credits_left)).toBe("0");
    const pub = await (await t.req("/v1/token/burns")).json();
    expect(pub.pendingBatches).toBe(2);
    expect(pub.burned).toBe("0");
  });

  it("only admins see and confirm burns; the server verifies the transfer onchain", async () => {
    expect((await t.req("/v1/admin/burns", { cookie: user.cookie })).status).toBe(403);
    const a = await (await t.req("/v1/admin/burns", { cookie: admin.cookie })).json();
    expect(a.batches.filter((x) => x.status === "pending")).toHaveLength(2);
    const pending = BigInt(a.pendingRaw);

    chain.transfer(h(20), { from: TREASURY, to: DEAD, value: 1n }); // far too little
    expect((await t.req("/v1/admin/burns", { method: "POST", cookie: admin.cookie, body: { txHash: h(20) } })).status).toBe(400);
    chain.transfer(h(21), { from: OTHER, to: DEAD, value: pending }); // not from the treasury
    expect((await t.req("/v1/admin/burns", { method: "POST", cookie: admin.cookie, body: { txHash: h(21) } })).status).toBe(400);
    chain.transfer(h(22), { from: TREASURY, to: OTHER, value: pending }); // not to the burn address
    expect((await t.req("/v1/admin/burns", { method: "POST", cookie: admin.cookie, body: { txHash: h(22) } })).status).toBe(400);
    expect((await t.req("/v1/admin/burns", { method: "POST", cookie: user.cookie, body: { txHash: h(23) } })).status).toBe(403);

    chain.transfer(h(23), { from: TREASURY, to: DEAD, value: pending });
    const ok = await t.req("/v1/admin/burns", { method: "POST", cookie: admin.cookie, body: { txHash: h(23) } });
    if (ok.status !== 201) console.log(await ok.clone().text());
    expect(ok.status).toBe(201);
    expect((await ok.json()).batches).toHaveLength(2);
    expect((await t.req("/v1/admin/burns", { method: "POST", cookie: admin.cookie, body: { txHash: h(23) } })).status).toBe(409);

    chain.burnLogs.push({ args: { from: TREASURY, to: DEAD, value: pending } });
    const pub = await (await t.req("/v1/token/burns")).json();
    expect(pub.pendingBatches).toBe(0);
    expect(pub.burnedRaw).toBe(pending.toString());
    expect(pub.burns[0].explorer).toBe(`https://elysium.kinetiq.xyz/explorer/tx/${h(23)}`);
    const stats = await (await t.req("/v1/stats")).json();
    expect(stats.token.burns.burnedRaw).toBe(pending.toString());
    expect(stats.token.payments).toBe("live");
  });

  it("does not attribute spending that happened before a user's first $TSRA deposit", async () => {
    const u2 = await login(t);
    await fund(t, u2.uid, "50");
    await spend(u2.uid, "30", "test:spend:u2");
    chain.transfer(h(30), { from: u2.account.address, to: TREASURY, value: 2_000_000n * E18 });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: u2.cookie, body: { txHash: h(30), asset: "tsra" } })).status).toBe(201);
    expect(await t.ctx.tsra.attribute()).toBeNull();
  });

  it("shows the holder tier on /v1/me from a cached balanceOf", async () => {
    chain.balances.set(user.account.address.toLowerCase(), 5_000n * E18);
    t.ctx.tsra.clearBalanceCache(); // login already cached the old balance (0)
    const me = await (await t.req("/v1/me", { cookie: user.cookie })).json();
    expect(me.tsraBalance).toBe("5000");
    expect(me.tier).toBe("Holder");
    expect(me.perks).toMatchObject({ discountPct: 10, freeImagesPerDay: 1, freeImagesLeft: 1 });
    const reads = chain.st.reads;
    await t.req("/v1/me", { cookie: user.cookie });
    expect(chain.st.reads).toBe(reads); // served from the 10-minute cache
    const none = await (await t.req("/v1/me", { cookie: admin.cookie })).json();
    expect(none.tier).toBeNull();
    expect(none.tsraBalance).toBe("0");
  });

  it("gives a free daily image, then the tier discount, and notes it on receipts", async () => {
    const before = (await (await t.req("/v1/balance", { cookie: user.cookie })).json()).credits;
    const free = await (await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "flux-schnell", prompt: "x" } })).json();
    expect(free.freePerk).toBe(true);
    expect(free.credits).toBe("0.0000");
    expect((await (await t.req("/v1/balance", { cookie: user.cookie })).json()).credits).toBe(before);

    const paid = await (await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "flux-schnell", prompt: "y", num_images: 2 } })).json();
    expect(paid.freePerk).toBeUndefined();
    expect(paid.discountPct).toBe(10);
    expect(paid.credits).toBe("0.0108"); // 0.0120 list - 10%
    await t.ctx.outputs.complete(paid.id, { images: [] });
    const done = await (await t.req(`/v1/outputs/${paid.id}`, { cookie: user.cookie })).json();
    const rc = await (await t.req(`/v1/receipts/${done.receipt}`)).json();
    expect(rc.body.tsraDiscountPct).toBe("10");

    // A failed free output gives the free image back.
    await t.ctx.outputs.fail(free.id, "test");
    const me = await (await t.req("/v1/me", { cookie: user.cookie })).json();
    expect(me.perks.freeImagesLeft).toBe(1);
  });

  it("caps the discount at PERK_MAX_DISCOUNT_PCT and applies it to GPU metering", async () => {
    const whale = await login(t);
    chain.balances.set(whale.account.address.toLowerCase(), 2_000_000n * E18);
    t.ctx.tsra.clearBalanceCache();
    await fund(t, whale.uid, "10");
    const me = await (await t.req("/v1/me", { cookie: whale.cookie })).json();
    expect(me.tier).toBe("Whale");
    expect(me.perks.discountPct).toBe(25);
    const start = new Date(Date.now() - 100_000);
    await t.db.query("INSERT INTO instances(id, user_id, gpu_type, gpu_count, status, rate_per_sec, last_metered_at) VALUES ('ins_t1',$1,'RTX 4090',1,'running',1000,$2)", [whale.uid, start.toISOString()]);
    const row = (await t.db.query("SELECT * FROM instances WHERE id='ins_t1'")).rows[0];
    const m = await t.ctx.gpus.meter(row, new Date(start.getTime() + 100_000));
    expect(m.charged).toBe(75_000n); // 100 s x 1000 micro/s x 0.75
    const rc = await t.db.query("SELECT body FROM receipts WHERE kind='gpu_seconds' ORDER BY created_at DESC LIMIT 1");
    expect(rc.rows[0].body.tsraDiscountPct).toBe("25");
  });

  it("falls back to no perks when the RPC fails", async () => {
    const u3 = await login(t);
    chain.st.fail = true;
    const me = await (await t.req("/v1/me", { cookie: u3.cookie })).json();
    chain.st.fail = false;
    expect(me.tier).toBeNull();
    expect(me.perks.discountPct).toBe(0);
  });
});
