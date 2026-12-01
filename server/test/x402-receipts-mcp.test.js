import { describe, it, expect, beforeAll } from "vitest";
import { setup, login, fund, fakeFetch } from "./helpers.js";
import { sealHours, createReceipt, verifyReceipt } from "../src/services/receipts.js";
import { b64, unb64 } from "../src/services/x402.js";

const PAY_TO = "0x3333333333333333333333333333333333333333";
const ASSET = "0xb88339CB7199b77E23DB6E890353E22632Ba630f";
const PAYER = "0x857b06519E91e3A54538791bDbb0E22373e36b66";

describe("x402 (v2 exact)", () => {
  let t, s;
  beforeAll(async () => {
    s = { verify: [], settle: [] };
    const fetch = fakeFetch([
      ["POST", /facilitator\.test\/verify/, (_u, b) => (s.verify.push(b), { body: { isValid: true, payer: PAYER } })],
      ["POST", /facilitator\.test\/settle/, (_u, b) => (s.settle.push(b), { body: { success: true, transaction: "0xabc", network: "eip155:999", payer: PAYER } })],
      ["POST", /queue\.fal\.run/, () => ({ body: { request_id: "r1", status_url: "https://queue.fal.run/x/requests/r1/status", response_url: "https://queue.fal.run/x/requests/r1" } })],
    ]);
    t = await setup({ env: { FAL_KEY: "k", X402_FACILITATOR_URL: "https://facilitator.test", X402_PAY_TO: PAY_TO, X402_ASSET: ASSET }, fetch });
  });

  const body = { model: "flux-schnell", prompt: "agent art" };

  it("answers 402 with a base64 PAYMENT-REQUIRED header in v2 shape", async () => {
    const r = await t.req("/v1/x402/outputs", { method: "POST", body });
    expect(r.status).toBe(402);
    const pr = unb64(r.headers.get("PAYMENT-REQUIRED"));
    expect(pr.x402Version).toBe(2);
    expect(pr.resource.url).toMatch(/\/v1\/x402\/outputs$/);
    expect(pr.accepts[0]).toMatchObject({ scheme: "exact", network: "eip155:999", asset: ASSET, payTo: PAY_TO, amount: "4200", extra: { name: "USDC", version: "2" } });
  });

  const payment = (nonce, amount = "4200") => ({
    x402Version: 2,
    accepted: { scheme: "exact", network: "eip155:999", amount, asset: ASSET, payTo: PAY_TO, maxTimeoutSeconds: 120, extra: { name: "USDC", version: "2" } },
    payload: { signature: "0x" + "11".repeat(65), authorization: { from: PAYER, to: PAY_TO, value: amount, validAfter: "0", validBefore: "9999999999", nonce } },
  });

  it("verifies, settles, books credits and starts the output", async () => {
    const r = await t.req("/v1/x402/outputs", { method: "POST", body, headers: { "PAYMENT-SIGNATURE": b64(payment("0x01")) } });
    expect(r.status).toBe(202);
    expect(unb64(r.headers.get("PAYMENT-RESPONSE"))).toMatchObject({ success: true, transaction: "0xabc", network: "eip155:999" });
    const o = await r.json();
    expect(o.status).toBe("running");
    expect(s.verify[0].paymentRequirements.amount).toBe("4200");
    expect(s.settle).toHaveLength(1);
  });

  it("rejects replays and underpayment", async () => {
    expect((await t.req("/v1/x402/outputs", { method: "POST", body, headers: { "PAYMENT-SIGNATURE": b64(payment("0x01")) } })).status).toBe(402);
    expect((await t.req("/v1/x402/outputs", { method: "POST", body, headers: { "PAYMENT-SIGNATURE": b64(payment("0x02", "1")) } })).status).toBe(402);
    expect(s.settle).toHaveLength(1);
  });

  it("returns 503 when x402 is not configured", async () => {
    const t2 = await setup({ env: { FAL_KEY: "k" } });
    expect((await t2.req("/v1/x402/outputs", { method: "POST", body })).status).toBe(503);
  });
});

describe("receipts sealed into Merkle roots", () => {
  let t;
  beforeAll(async () => {
    t = await setup();
  });

  it("seals past hours, returns proofs, and verifies them", async () => {
    const ids = [];
    await t.db.tx(async (q) => {
      for (let i = 0; i < 5; i++) ids.push((await createReceipt(q, { kind: "output", body: { n: i, credits: "0.0028" } })).id);
    });
    await t.db.query("UPDATE receipts SET hour = hour - interval '1 hour'");
    const sealed = await sealHours(t.db);
    expect(sealed[0].count).toBe(5);
    const r = await (await t.req(`/v1/receipts/${ids[2]}`)).json();
    expect(r.sealed).toBe(true);
    expect(r.root).toBe(sealed[0].root);
    expect(verifyReceipt({ body: r.body, leaf: r.leaf, proof: r.proof, root: r.root }).valid).toBe(true);
    const v = await (await t.req("/v1/receipts/verify", { method: "POST", body: { id: ids[2] } })).json();
    expect(v.valid).toBe(true);
    const tampered = verifyReceipt({ body: { ...r.body, credits: "0.0001" }, proof: r.proof, root: r.root });
    expect(tampered.valid).toBe(false);
  });
});

describe("MCP over streamable HTTP", () => {
  it("lists tools and returns the balance for the API key's owner", async () => {
    const t = await setup();
    const u = await login(t);
    await fund(t, u.uid, "3");
    const k = await (await t.req("/v1/api-keys", { method: "POST", cookie: u.cookie, body: { name: "mcp" } })).json();
    const call = (msg) =>
      t.req("/mcp", { method: "POST", body: msg, headers: { authorization: `Bearer ${k.key}`, accept: "application/json, text/event-stream" } });
    expect((await t.req("/mcp", { method: "POST", body: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status).toBe(401);
    const init = await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } });
    expect(init.status).toBe(200);
    const tools = await (await call({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })).json();
    expect(tools.result.tools.map((x) => x.name)).toEqual(expect.arrayContaining(["list_models", "create_output", "list_gpus", "rent_gpu", "stop_instance", "get_balance"]));
    const bal = await (await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_balance", arguments: {} } })).json();
    expect(JSON.parse(bal.result.content[0].text).credits).toBe("3.0000");
  });
});
