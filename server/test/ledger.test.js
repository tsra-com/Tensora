import { describe, it, expect, beforeAll } from "vitest";
import { setup, login, fund } from "./helpers.js";
import * as L from "../src/services/ledger.js";
import { toMicro, fmtCredits, big } from "../src/lib/util.js";

const sumAll = async (db) => big((await db.query("SELECT COALESCE(SUM(amount),0) AS s FROM balances")).rows[0].s);
const entriesBalanced = async (db) =>
  (await db.query("SELECT txn_id FROM ledger_entries GROUP BY txn_id HAVING SUM(amount) <> 0")).rows.length === 0;

describe("credits ledger", () => {
  let t, uid;
  beforeAll(async () => {
    t = await setup();
    uid = (await login(t)).uid;
    await fund(t, uid, "10");
  });

  it("formats and parses credits without rounding up", () => {
    expect(fmtCredits(1_234_567n)).toBe("1.2345");
    expect(toMicro("0.1234569")).toBe(123_456n);
  });

  it("rejects unbalanced transactions", async () => {
    await expect(t.db.tx((q) => L.post(q, { key: "bad", kind: "adjust", entries: [{ account: L.acct.user(uid), amount: 5n }] }))).rejects.toThrow(/Unbalanced/);
  });

  it("is idempotent on the idempotency key", async () => {
    const e = [{ account: L.acct.adjust, amount: -1n }, { account: L.acct.user(uid), amount: 1n }];
    const a = await t.db.tx((q) => L.post(q, { key: "same", kind: "adjust", userId: uid, entries: e }));
    const b = await t.db.tx((q) => L.post(q, { key: "same", kind: "adjust", userId: uid, entries: e }));
    expect(b.duplicate).toBe(true);
    expect(b.id).toEqual(a.id);
  });

  it("never lets a user balance go negative", async () => {
    await expect(t.db.tx((q) => L.reserve(q, { uid, amount: toMicro("1000"), key: "too-much" }))).rejects.toMatchObject({ status: 402 });
    await expect(
      t.db.tx((q) => L.post(q, { key: "neg", kind: "adjust", entries: [{ account: L.acct.user(uid), amount: -toMicro("1000") }, { account: L.acct.adjust, amount: toMicro("1000") }] })),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("reserve -> settle charges only the actual amount and returns the rest", async () => {
    const before = await L.balanceOf(t.db, L.acct.user(uid));
    await t.db.tx((q) => L.reserve(q, { uid, amount: toMicro("2"), key: "r1" }));
    await t.db.tx((q) => L.settle(q, { uid, held: toMicro("2"), charge: toMicro("0.5"), key: "s1" }));
    expect(await L.balanceOf(t.db, L.acct.user(uid))).toBe(before - toMicro("0.5"));
    expect(await L.balanceOf(t.db, L.acct.hold(uid))).toBe(0n);
  });

  it("keeps the whole ledger at zero-sum", async () => {
    expect(await sumAll(t.db)).toBe(0n);
    expect(await entriesBalanced(t.db)).toBe(true);
  });

  it("enforces agent budgets and the kill switch", async () => {
    const { cookie } = await login(t);
    const me = await (await t.req("/v1/me", { cookie })).json();
    await fund(t, me.id, "5");
    const k = await (await t.req("/v1/api-keys", { method: "POST", cookie, body: { name: "bot", dailyCap: 1 } })).json();
    await t.db.tx((q) => L.reserve(q, { uid: me.id, amount: toMicro("0.8"), key: "b1", apiKeyId: k.id }));
    await expect(t.db.tx((q) => L.reserve(q, { uid: me.id, amount: toMicro("0.3"), key: "b2", apiKeyId: k.id }))).rejects.toMatchObject({ status: 403 });
    await t.req(`/v1/api-keys/${k.id}`, { method: "PATCH", cookie, body: { killed: true, dailyCap: null } });
    await expect(t.db.tx((q) => L.reserve(q, { uid: me.id, amount: 1n, key: "b3", apiKeyId: k.id }))).rejects.toMatchObject({ status: 403 });
  });
});
