import { describe, it, expect, beforeAll } from "vitest";
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { setup, login } from "./helpers.js";

describe("SIWE auth, sessions and API keys", () => {
  let t;
  beforeAll(async () => {
    t = await setup();
  });

  it("signs in with a real SIWE signature and reads /v1/me", async () => {
    const { account, cookie } = await login(t);
    const me = await (await t.req("/v1/me", { cookie })).json();
    expect(me.address).toBe(account.address.toLowerCase());
    expect(me.credits).toBe("0.0000");
    expect(me.via).toBe("session");
  });

  it("rejects a replayed nonce", async () => {
    const { message, signature } = await login(t);
    const res = await t.req("/v1/auth/verify", { method: "POST", body: { message, signature } });
    expect(res.status).toBe(401);
  });

  it("rejects a signature from another wallet", async () => {
    const a = privateKeyToAccount(generatePrivateKey());
    const b = privateKeyToAccount(generatePrivateKey());
    const n = await (await t.req("/v1/auth/nonce")).json();
    const message = createSiweMessage({ address: a.address, chainId: n.chainId, domain: n.domain, nonce: n.nonce, uri: n.uri, version: "1" });
    const signature = await b.signMessage({ message });
    const res = await t.req("/v1/auth/verify", { method: "POST", body: { message, signature } });
    expect(res.status).toBe(401);
  });

  it("rejects a message for another domain", async () => {
    const a = privateKeyToAccount(generatePrivateKey());
    const n = await (await t.req("/v1/auth/nonce")).json();
    const message = createSiweMessage({ address: a.address, chainId: n.chainId, domain: "evil.example", nonce: n.nonce, uri: "https://evil.example", version: "1" });
    const res = await t.req("/v1/auth/verify", { method: "POST", body: { message, signature: await a.signMessage({ message }) } });
    expect(res.status).toBe(401);
  });

  it("requires auth for private endpoints", async () => {
    expect((await t.req("/v1/me")).status).toBe(401);
    expect((await t.req("/v1/balance", { headers: { authorization: "Bearer tsra_live_nope" } })).status).toBe(401);
  });

  it("creates an API key shown once, authenticates with it, and revokes it", async () => {
    const { cookie } = await login(t);
    const res = await t.req("/v1/api-keys", { method: "POST", cookie, body: { name: "agent", dailyCap: 5 } });
    expect(res.status).toBe(201);
    const k = await res.json();
    expect(k.key).toMatch(/^tsra_live_/);
    expect(k.dailyCap).toBe("5.0000");
    const list = await (await t.req("/v1/api-keys", { cookie })).json();
    expect(list.keys[0]).not.toHaveProperty("key");
    const auth = { authorization: `Bearer ${k.key}` };
    const me = await (await t.req("/v1/me", { headers: auth })).json();
    expect(me.via).toBe("key");
    // keys cannot mint keys
    expect((await t.req("/v1/api-keys", { method: "POST", headers: auth, body: { name: "x" } })).status).toBe(403);
    expect((await t.req(`/v1/api-keys/${k.id}`, { method: "DELETE", cookie })).status).toBe(200);
    expect((await t.req("/v1/me", { headers: auth })).status).toBe(401);
  });

  it("manages SSH keys with validation", async () => {
    const { cookie } = await login(t);
    const bad = await t.req("/v1/ssh-keys", { method: "POST", cookie, body: { name: "x", publicKey: "-----BEGIN OPENSSH PRIVATE KEY-----" } });
    expect(bad.status).toBe(400);
    const { SSH_ED25519 } = await import("./helpers.js");
    const ok = await t.req("/v1/ssh-keys", { method: "POST", cookie, body: { name: "laptop", publicKey: SSH_ED25519 } });
    expect(ok.status).toBe(201);
    expect((await ok.json()).fingerprint).toMatch(/^SHA256:/);
    expect((await t.req("/v1/ssh-keys", { method: "POST", cookie, body: { name: "dup", publicKey: SSH_ED25519 } })).status).toBe(409);
  });
});
