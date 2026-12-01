// End-to-end smoke test against a running server.
// Usage: BASE_URL=http://localhost:8787 node scripts/smoke.js
import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";

const BASE = (process.env.BASE_URL || "http://localhost:8787").replace(/\/$/, "");
const step = (m) => console.log(`- ${m}`);
const must = async (res, status) => {
  const body = await res.text();
  if (res.status !== status) throw new Error(`${res.url} -> ${res.status} (expected ${status}): ${body}`);
  return body ? JSON.parse(body) : null;
};

const h = await must(await fetch(`${BASE}/healthz`), 200);
step(`healthz ok (db: ${h.db})`);

const account = privateKeyToAccount(generatePrivateKey());
const n = await must(await fetch(`${BASE}/v1/auth/nonce`), 200);
const message = createSiweMessage({ address: account.address, chainId: n.chainId, domain: n.domain, nonce: n.nonce, uri: n.uri, version: "1", statement: n.statement });
const signature = await account.signMessage({ message });
const v = await fetch(`${BASE}/v1/auth/verify`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message, signature }) });
const user = await must(v, 200);
const cookie = v.headers.get("set-cookie").split(";")[0];
step(`SIWE sign-in ok as ${user.user.address}`);

const me = await must(await fetch(`${BASE}/v1/me`, { headers: { cookie } }), 200);
step(`/v1/me ok, credits ${me.credits}`);

const key = await must(await fetch(`${BASE}/v1/api-keys`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ name: "smoke", dailyCap: 1 }) }), 201);
step(`API key created (${key.prefix}…), shown once`);

const viaKey = await must(await fetch(`${BASE}/v1/balance`, { headers: { authorization: `Bearer ${key.key}` } }), 200);
step(`bearer auth ok, balance ${viaKey.credits}`);

const { models } = await must(await fetch(`${BASE}/v1/models`), 200);
step(`models: ${models.filter((m) => m.enabled).length} enabled of ${models.length}`);

await must(await fetch(`${BASE}/v1/api-keys/${key.id}`, { method: "DELETE", headers: { cookie } }), 200);
step("API key revoked");
console.log("SMOKE OK");
