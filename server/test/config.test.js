import { describe, it, expect, beforeAll } from "vitest";
import { setup } from "./helpers.js";

describe("public /v1/config", () => {
  let t;
  beforeAll(async () => {
    t = await setup();
  });

  it("returns brand, chain info for wallets, credit price and token status without auth", async () => {
    const res = await t.req("/v1/config");
    expect(res.status).toBe(200);
    const c = await res.json();
    expect(typeof c.brand).toBe("string");
    expect(c.token.launched).toBe(false);
    expect(c.token.address).toBeUndefined();
    expect(typeof c.chain.id).toBe("number");
    expect(c.chain).toHaveProperty("rpcUrl");
    expect(c.chain).toHaveProperty("usdc");
    expect(c.chain).toHaveProperty("treasury");
    expect(c.chain.usdcDecimals).toBe(6);
    expect(c.creditPriceUsdc).toBeGreaterThan(0);
    expect(c.providers).toEqual(expect.objectContaining({ models: expect.any(Boolean), gpus: expect.any(Boolean) }));
  });
});

describe("SIWE nonce with address", () => {
  it("returns a ready-to-sign message that the verify endpoint accepts", async () => {
    const { privateKeyToAccount, generatePrivateKey } = await import("viem/accounts");
    const t = await setup();
    const a = privateKeyToAccount(generatePrivateKey());
    const n = await (await t.req(`/v1/auth/nonce?address=${a.address.toLowerCase()}`)).json();
    expect(n.message).toContain(a.address); // checksummed
    expect(n.message).toContain(`Nonce: ${n.nonce}`);
    const res = await t.req("/v1/auth/verify", { method: "POST", body: { message: n.message, signature: await a.signMessage({ message: n.message }) } });
    expect(res.status).toBe(200);
    const bad = await t.req("/v1/auth/nonce?address=0x123");
    expect(bad.status).toBe(400);
  });
});
