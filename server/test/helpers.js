import { privateKeyToAccount, generatePrivateKey } from "viem/accounts";
import { createSiweMessage } from "viem/siwe";
import { loadConfig } from "../src/config.js";
import { createDb } from "../src/db.js";
import { createContext } from "../src/context.js";
import { createApp } from "../src/app.js";

export const BASE = "http://localhost:8787";

/** A tiny fetch router for provider mocks: routes = [[method, regex, handler(url, body, init) => {status, body}]] */
export function fakeFetch(routes, calls = []) {
  return async (url, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, url: String(url), body, headers: init.headers });
    for (const [m, re, h] of routes) {
      if (m === method && re.test(String(url))) {
        const r = await h(String(url), body, init);
        return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status || 200, headers: { "content-type": "application/json" } });
      }
    }
    return new Response(JSON.stringify({ error: "no route", url, method }), { status: 599 });
  };
}

export async function setup({ env = {}, fetch, chainClient = null } = {}) {
  const cfg = loadConfig({ NODE_ENV: "test", PUBLIC_URL: BASE, SESSION_SECRET: "test-secret-test-secret-test-secret-123", RATE_LIMIT_PER_MIN: "10000", ...env });
  // Default: in-process PGlite. Set TEST_DATABASE_URL (e.g. postgres://user@host:5432/postgres) to run
  // every test against a fresh database on a real PostgreSQL server instead.
  let db;
  if (process.env.TEST_DATABASE_URL) {
    const admin = await createDb(process.env.TEST_DATABASE_URL);
    const name = `tensora_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    await admin.query(`CREATE DATABASE ${name}`);
    await admin.close();
    const u = new URL(process.env.TEST_DATABASE_URL);
    u.pathname = `/${name}`;
    db = await createDb(u.toString());
  } else db = await createDb("");
  const ctx = await createContext({ cfg, db, fetch, chainClient, log: () => {} });
  const app = createApp(ctx);
  const req = (path, { method = "GET", body, headers = {}, cookie } = {}) =>
    app.request(BASE + path, {
      method,
      headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
  return { ctx, app, db, cfg, req };
}

/** Full SIWE login with a fresh local key; returns { account, cookie, uid } */
export async function login(t, pk = generatePrivateKey()) {
  const account = privateKeyToAccount(pk);
  const n = await (await t.req("/v1/auth/nonce")).json();
  const message = createSiweMessage({ address: account.address, chainId: n.chainId, domain: n.domain, nonce: n.nonce, uri: n.uri, version: "1", statement: n.statement });
  const signature = await account.signMessage({ message });
  const res = await t.req("/v1/auth/verify", { method: "POST", body: { message, signature } });
  if (res.status !== 200) throw new Error(`login failed ${res.status} ${await res.text()}`);
  const cookie = res.headers.get("set-cookie").split(";")[0];
  const me = await (await t.req("/v1/me", { cookie })).json();
  return { account, cookie, uid: me.id, message, signature };
}

/** Give a user credits directly through the ledger (test-only shortcut). */
export async function fund(t, uid, credits) {
  const L = await import("../src/services/ledger.js");
  const { toMicro } = await import("../src/lib/util.js");
  const micro = toMicro(credits);
  await t.db.tx((q) => L.post(q, { key: `fund:${uid}:${Math.random()}`, kind: "adjust", userId: uid, entries: [{ account: L.acct.adjust, amount: -micro }, { account: L.acct.user(uid), amount: micro }] }));
}

export const SSH_ED25519 = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMilZwFmVVyYOA0zEPLtkQRPH+F/PAWo+YrWXF3JKn6x test@tensora";
