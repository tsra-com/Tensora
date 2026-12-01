import { describe, it, expect, beforeAll } from "vitest";
import { setup, login, fund, fakeFetch, BASE } from "./helpers.js";

const TREASURY = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";
const h = (n) => "0x" + String(n).padStart(64, "0");
const HL = /api\.hyperliquid\.xyz\/info/;

/** Fake viem client for native transfers: transactions + receipts. */
function nativeChain() {
  const txs = new Map();
  let head = 1000n;
  return {
    setHead: (n) => (head = n),
    async getTransaction({ hash }) {
      const t = txs.get(hash);
      if (!t) throw new Error("not found");
      return t.tx;
    },
    async getTransactionReceipt({ hash }) {
      const t = txs.get(hash);
      if (!t) throw new Error("not found");
      return t.receipt;
    },
    async getBlockNumber() {
      return head;
    },
    add(hash, { from, to, value, block = 990n, status = "success" }) {
      txs.set(hash, { tx: { hash, from, to, value, blockNumber: block }, receipt: { status, blockNumber: block, logs: [] } });
    },
  };
}

describe("HYPE deposits (native, priced from Hyperliquid)", () => {
  let t, user, chain, price;
  beforeAll(async () => {
    chain = nativeChain();
    price = "25.5";
    const fetch = fakeFetch([["POST", HL, async (_u, body) => (body?.type === "allMids" ? { body: { HYPE: price, BTC: "90000" } } : { status: 400, body: {} })]]);
    t = await setup({ env: { TREASURY_ADDRESS: TREASURY, MIN_CONFIRMATIONS: "3" }, chainClient: chain, fetch });
    user = await login(t);
  });

  it("lists HYPE as an enabled deposit asset and kHYPE/UBTC as coming soon", async () => {
    const info = await (await t.req("/v1/deposits/info")).json();
    expect(info.assets.hype.enabled).toBe(true);
    expect(info.assets.khype.enabled).toBe(false);
    expect(info.assets.ubtc.status).toBe("coming_soon");
    const cfg = await (await t.req("/v1/config")).json();
    expect(cfg.depositAssets.hype).toBe(true);
  });

  it("quotes the current HYPE price after the haircut", async () => {
    const q = await (await t.req("/v1/deposits/hype-price")).json();
    expect(q.mid).toBe(25.5);
    expect(q.priceUsd).toBeCloseTo(24.99, 6);
  });

  it("credits a direct HYPE transfer at the Hyperliquid mid minus the 2% haircut, truncated", async () => {
    chain.add(h(1), { from: user.account.address, to: TREASURY, value: 2n * 10n ** 18n }); // 2 HYPE
    const res = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(1), asset: "hype" } });
    expect(res.status).toBe(201);
    const b = await res.json();
    // 2 x 25.5 x 0.98 = 49.98 USD -> 49.98 / 0.70 = 71.4 credits
    expect(b.usd).toBeCloseTo(49.98, 6);
    expect(b.priceUsd).toBeCloseTo(24.99, 6);
    expect(b.credited).toBe("71.4000");
    const list = await (await t.req("/v1/deposits", { cookie: user.cookie })).json();
    expect(list.deposits[0]).toMatchObject({ asset: "hype", amount: 2 });
    expect(list.deposits[0].priceUsd).toBeCloseTo(24.99, 6);
  });

  it("refuses replays, wrong recipient, wrong sender, zero value and unconfirmed or failed transactions", async () => {
    const post = (hash) => t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: hash, asset: "hype" } });
    expect((await post(h(1))).status).toBe(409);
    chain.add(h(2), { from: user.account.address, to: OTHER, value: 10n ** 18n });
    expect((await post(h(2))).status).toBe(400);
    chain.add(h(3), { from: OTHER, to: TREASURY, value: 10n ** 18n });
    expect((await post(h(3))).status).toBe(400);
    chain.add(h(4), { from: user.account.address, to: TREASURY, value: 0n });
    expect((await post(h(4))).status).toBe(400);
    chain.add(h(5), { from: user.account.address, to: TREASURY, value: 10n ** 18n, block: 999n });
    const r = await post(h(5));
    expect(r.status).toBe(409);
    expect((await r.json()).error.code).toBe("not_confirmed");
    chain.add(h(6), { from: user.account.address, to: TREASURY, value: 10n ** 18n, status: "reverted" });
    expect((await post(h(6))).status).toBe(400);
  });

  it("enforces the minimum USD value", async () => {
    chain.add(h(7), { from: user.account.address, to: TREASURY, value: 10n ** 17n }); // 0.1 HYPE ~ 2.5 USD
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(7), asset: "hype" } })).status).toBe(400);
  });

  it("refuses to credit when the price cannot be fetched, and never guesses", async () => {
    const chain2 = nativeChain();
    const t2 = await setup({ env: { TREASURY_ADDRESS: TREASURY, MIN_CONFIRMATIONS: "1" }, chainClient: chain2, fetch: fakeFetch([["POST", HL, async () => ({ status: 500, body: {} })]]) });
    const u2 = await login(t2);
    chain2.add(h(8), { from: u2.account.address, to: TREASURY, value: 10n ** 18n });
    const r = await t2.req("/v1/deposits", { method: "POST", cookie: u2.cookie, body: { txHash: h(8), asset: "hype" } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("price_unavailable");
    const bal = await (await t2.req("/v1/balance", { cookie: u2.cookie })).json();
    expect(Number(bal.credits)).toBe(0);
  });

  it("answers kHYPE as coming soon and is off without a treasury", async () => {
    const r = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(9), asset: "khype" } });
    expect(r.status).toBe(409);
    expect((await r.json()).error.code).toBe("coming_soon");
    const t3 = await setup({ chainClient: nativeChain() });
    const u3 = await login(t3);
    const r3 = await t3.req("/v1/deposits", { method: "POST", cookie: u3.cookie, body: { txHash: h(1), asset: "hype" } });
    expect(r3.status).toBe(503);
  });
});

// Minimal valid file headers
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 2)]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBP"), Buffer.alloc(64, 3)]);

describe("uploads to fal storage", () => {
  let t, user, calls;
  const upload = (body, headers = {}) => t.app.request(BASE + "/v1/uploads", { method: "POST", body, headers: { cookie: user.cookie, "content-type": "application/octet-stream", ...headers } });
  beforeAll(async () => {
    calls = [];
    const fetch = async (url, init = {}) => {
      calls.push({ url: String(url), init });
      if (/rest\.fal\.ai\/storage\/upload\/initiate\?storage_type=fal-cdn-v3/.test(url))
        return new Response(JSON.stringify({ upload_url: "https://upload.example/put/abc", file_url: "https://v3.fal.media/files/abc.png" }), { status: 200 });
      if (String(url).startsWith("https://upload.example/put/")) return new Response(null, { status: 200 });
      return new Response("{}", { status: 599 });
    };
    t = await setup({ env: { FAL_KEY: "k", UPLOAD_MAX_MB: "0.001" }, fetch });
    user = await login(t);
  });

  it("uploads a PNG with the two-step fal flow and returns the https URL", async () => {
    const r = await upload(PNG);
    expect(r.status).toBe(201);
    const b = await r.json();
    expect(b.url).toBe("https://v3.fal.media/files/abc.png");
    expect(b.contentType).toBe("image/png");
    const init = calls.find((c) => /initiate/.test(c.url));
    expect(init.init.headers.Authorization).toBe("Key k");
    expect(JSON.parse(init.init.body).content_type).toBe("image/png");
    const put = calls.find((c) => c.url.startsWith("https://upload.example/put/"));
    expect(put.init.method).toBe("PUT");
    expect(put.init.headers["Content-Type"]).toBe("image/png");
    const list = await (await t.req("/v1/uploads", { cookie: user.cookie })).json();
    expect(list.uploads).toHaveLength(1);
  });

  it("detects JPEG and WebP by magic bytes, ignoring the client's content type", async () => {
    expect((await (await upload(JPG, { "content-type": "image/png" })).json()).contentType).toBe("image/jpeg");
    expect((await (await upload(WEBP)).json()).contentType).toBe("image/webp");
  });

  it("rejects other files, oversized bodies and anonymous callers", async () => {
    expect((await upload(Buffer.from("GIF89a" + "x".repeat(40)))).status).toBe(415);
    expect((await upload(Buffer.concat([PNG, Buffer.alloc(2000)]))).status).toBe(413);
    const anon = await t.app.request(BASE + "/v1/uploads", { method: "POST", body: PNG });
    expect(anon.status).toBe(401);
  });

  it("says fal.ai is not configured when FAL_KEY is missing", async () => {
    const t2 = await setup();
    const u2 = await login(t2);
    const r = await t2.app.request(BASE + "/v1/uploads", { method: "POST", body: PNG, headers: { cookie: u2.cookie } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("provider_not_configured");
  });
});

describe("serverless endpoints on Runpod Serverless", () => {
  let t, user, calls, jobState;
  beforeAll(async () => {
    calls = [];
    jobState = { status: "IN_QUEUE" };
    const fetch = fakeFetch(
      [
        ["GET", /api\.runpod\.io\/v2\/catalog\/gpus\?product=SERVERLESS/, async () => ({
          body: { gpus: [
            { id: "NVIDIA GeForce RTX 4090", name: "RTX 4090", pool: "ADA_24", memory: 24, price: { secure: 0.69, community: 0.34, serverless: 1.1 } },
            { id: "NVIDIA L4", name: "L4", pool: "ADA_24", memory: 24, price: { secure: 0.43, community: 0.3, serverless: 0.9 } },
            { id: "NVIDIA H100 80GB HBM3", name: "H100 SXM", pool: "HOPPER_141", memory: 80, price: { secure: 2.69, community: 2.0, serverless: 4.5 } },
            { id: "NVIDIA B300", name: "B300", pool: null, memory: 288, price: { secure: 6, community: 5 } },
          ] },
        })],
        ["POST", /api\.runpod\.io\/v2\/serverless$/, async () => ({ status: 201, body: { id: "ep_rp1", requestUrls: { run: "https://api.runpod.ai/v2/ep_rp1/run" } } })],
        ["DELETE", /api\.runpod\.io\/v2\/serverless\/ep_rp1/, async () => ({ status: 204 })],
        ["POST", /api\.runpod\.ai\/v2\/ep_rp1\/run$/, async () => ({ body: { id: "job-1", status: "IN_QUEUE" } })],
        ["POST", /api\.runpod\.ai\/v2\/ep_rp1\/runsync$/, async () => ({ body: { id: "job-2", status: "COMPLETED", delayTime: 800, executionTime: 2500, output: { text: "hi" } } })],
        ["GET", /api\.runpod\.ai\/v2\/ep_rp1\/status\/job-1/, async () => ({ body: { id: "job-1", ...jobState } })],
      ],
      calls,
    );
    t = await setup({ env: { RUNPOD_API_KEY: "rk", SERVERLESS_MARKUP: "2", SERVERLESS_MIN_BALANCE_SECONDS: "60" }, fetch });
    user = await login(t);
  });

  it("lists serverless pools priced at the most expensive member x markup", async () => {
    const r = await (await t.req("/v1/serverless/pools", { cookie: user.cookie })).json();
    expect(r.pools.map((p) => p.id)).toEqual(["ADA_24", "HOPPER_141"]);
    // 1.1 $/h x 2 = 2.2 credits/h ; per second ceil(2.2e6/3600) = 612 micro-credits -> 2.2032 credits/h
    expect(r.pools[0].creditsPerHour).toBe("2.2032");
    expect(t.ctx.serverless.ratePerSec(1.1)).toBe(612n);
  });

  let ep;
  it("creates a scale-to-zero endpoint from a Hugging Face model with the official vLLM worker", async () => {
    const r = await t.req("/v1/serverless", { method: "POST", cookie: user.cookie, body: { name: "chat", source: "huggingface", model: "Qwen/Qwen2.5-0.5B-Instruct", gpuPool: "ADA_24", workersMax: 2 } });
    expect(r.status).toBe(201);
    ep = await r.json();
    const create = calls.find((c) => c.method === "POST" && /\/v2\/serverless$/.test(c.url));
    expect(create.body).toMatchObject({ type: "QUEUE", image: "runpod/worker-v1-vllm:v2.32.1", env: { MODEL_NAME: "Qwen/Qwen2.5-0.5B-Instruct" }, gpu: { pools: ["ADA_24"], count: 1 } });
    expect(create.body.workers).toMatchObject({ min: 0, max: 2 });
    expect(ep.status).toBe("active");
  });

  it("validates sources and pools", async () => {
    expect((await t.req("/v1/serverless", { method: "POST", cookie: user.cookie, body: { source: "huggingface", model: "not a repo", gpuPool: "ADA_24" } })).status).toBe(400);
    expect((await t.req("/v1/serverless", { method: "POST", cookie: user.cookie, body: { source: "image", image: "UPPER/Case", gpuPool: "ADA_24" } })).status).toBe(400);
    expect((await t.req("/v1/serverless", { method: "POST", cookie: user.cookie, body: { source: "image", image: "acme/worker:1", gpuPool: "NOPE" } })).status).toBe(400);
  });

  it("refuses jobs without enough credits for the minimum run", async () => {
    const r = await t.req(`/v1/serverless/${ep.id}/run`, { method: "POST", cookie: user.cookie, body: { input: { prompt: "hi" } } });
    expect(r.status).toBe(402);
  });

  it("runs a job, polls it, and charges execution seconds once with a receipt", async () => {
    await fund(t, user.uid, 5);
    const r = await t.req(`/v1/serverless/${ep.id}/run`, { method: "POST", cookie: user.cookie, body: { input: { prompt: "hi" } } });
    expect(r.status).toBe(202);
    const job = await r.json();
    expect(job.status).toBe("IN_QUEUE");
    expect(Number(job.charged)).toBe(0);
    jobState = { status: "COMPLETED", delayTime: 1200, executionTime: 3400, output: { text: "hello" } };
    const done = await (await t.req(`/v1/serverless/jobs/${job.id}`, { cookie: user.cookie })).json();
    expect(done.status).toBe("COMPLETED");
    expect(done.output).toEqual({ text: "hello" });
    expect(done.charged).toBe("0.0024"); // ceil(3.4 s) = 4 s x 612 micro = 2448 micro
    expect(done.receipt).toMatch(/^rcp_/);
    const again = await (await t.req(`/v1/serverless/jobs/${job.id}`, { cookie: user.cookie })).json();
    expect(again.charged).toBe("0.0024");
    const bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("4.9975");
    const { rows } = await t.db.query("SELECT charged FROM serverless_jobs WHERE id=$1", [job.id]);
    expect(String(rows[0].charged)).toBe("2448");
  });

  it("runsync returns the result and charges immediately", async () => {
    const r = await t.req(`/v1/serverless/${ep.id}/runsync`, { method: "POST", cookie: user.cookie, body: { input: { prompt: "x" } } });
    const j = await r.json();
    expect(j.status).toBe("COMPLETED");
    expect(j.charged).toBe("0.0018"); // 3 s x 612 = 1836 micro
    const list = await (await t.req(`/v1/serverless/${ep.id}/jobs`, { cookie: user.cookie })).json();
    expect(list.jobs).toHaveLength(2);
  });

  it("respects agent budgets for API keys", async () => {
    const k = await (await t.req("/v1/api-keys", { method: "POST", cookie: user.cookie, body: { name: "agent", totalCap: 0.01 } })).json();
    const r = await t.app.request(BASE + `/v1/serverless/${ep.id}/run`, { method: "POST", body: JSON.stringify({ input: {} }), headers: { authorization: `Bearer ${k.key}`, "content-type": "application/json" } });
    expect(r.status).toBe(403);
  });

  it("deletes the endpoint on Runpod and hides it", async () => {
    const r = await t.req(`/v1/serverless/${ep.id}`, { method: "DELETE", cookie: user.cookie });
    expect((await r.json()).status).toBe("deleted");
    expect(calls.some((c) => c.method === "DELETE" && /\/v2\/serverless\/ep_rp1/.test(c.url))).toBe(true);
    const list = await (await t.req("/v1/serverless", { cookie: user.cookie })).json();
    expect(list.endpoints).toHaveLength(0);
  });

  it("says Runpod is not configured without a key", async () => {
    const t2 = await setup();
    const u2 = await login(t2);
    const r = await t2.req("/v1/serverless/pools", { cookie: u2.cookie });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("provider_not_configured");
  });
});
