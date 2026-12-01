import { describe, it, expect, beforeAll } from "vitest";
import { setup } from "./helpers.js";
import { loadConfig } from "../src/config.js";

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

describe("production safety", () => {
  const base = { NODE_ENV: "production", SESSION_SECRET: "x".repeat(40), PUBLIC_URL: "https://entertensora.com" };
  it("refuses to start in production without a persistent database", () => {
    expect(() => loadConfig({ ...base })).toThrow(/DATABASE_URL is required/);
    expect(() => loadConfig({ ...base, DATABASE_URL: "pglite:" })).toThrow(/DATABASE_URL is required/);
  });
  it("accepts a postgres URL, or an explicit opt-in for throwaway demos", () => {
    expect(() => loadConfig({ ...base, DATABASE_URL: "postgres://u:p@db:5432/tensora" })).not.toThrow();
    expect(() => loadConfig({ ...base, ALLOW_EPHEMERAL_DB: "true" })).not.toThrow();
  });
});

describe("chain defaults", () => {
  it("uses the verified Elysium USDC when none is set, and keeps an explicit one", () => {
    const base = { NODE_ENV: "development", CHAIN_ID: "99901" };
    expect(loadConfig(base).USDC_ADDRESS).toBe("0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65");
    expect(loadConfig({ ...base, TREASURY_ADDRESS: "0x" + "1".repeat(40) }).depositsEnabled).toBe(true);
    const other = "0x" + "2".repeat(40);
    expect(loadConfig({ ...base, USDC_ADDRESS: other }).USDC_ADDRESS.toLowerCase()).toBe(other);
    expect(loadConfig({ NODE_ENV: "development", CHAIN_ID: "999" }).USDC_ADDRESS).toBeFalsy();
  });
});
