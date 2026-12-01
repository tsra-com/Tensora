import { describe, it, expect, beforeAll } from "vitest";
import { encodeEventTopics, encodeAbiParameters, erc20Abi } from "viem";
import { setup, login } from "./helpers.js";

const USDC = "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65";
const TREASURY = "0x1111111111111111111111111111111111111111";
const OTHER = "0x2222222222222222222222222222222222222222";

/** A fake viem public client backed by an in-memory set of receipts (mock RPC). */
function fakeChain() {
  const receipts = new Map();
  let head = 1000n;
  return {
    receipts,
    setHead: (n) => (head = n),
    async getTransactionReceipt({ hash }) {
      const r = receipts.get(hash);
      if (!r) throw new Error("not found");
      return r;
    },
    async getBlockNumber() {
      return head;
    },
    add(hash, { from, to, value, block = 990n, status = "success", token = USDC }) {
      const topics = encodeEventTopics({ abi: erc20Abi, eventName: "Transfer", args: { from, to } });
      receipts.set(hash, {
        status,
        blockNumber: block,
        logs: [{ address: token, topics, data: encodeAbiParameters([{ type: "uint256" }], [value]), logIndex: 3, blockNumber: block, transactionHash: hash }],
      });
    },
  };
}
const h = (n) => "0x" + String(n).padStart(64, "0");

describe("USDC deposits", () => {
  let t, user, chain;
  beforeAll(async () => {
    chain = fakeChain();
    t = await setup({ env: { USDC_ADDRESS: USDC, TREASURY_ADDRESS: TREASURY, MIN_CONFIRMATIONS: "3" }, chainClient: chain });
    user = await login(t);
  });

  it("credits a verified transfer at 0.70 USDC per credit, truncated", async () => {
    chain.add(h(1), { from: user.account.address, to: TREASURY, value: 10_000_000n }); // 10 USDC
    const res = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(1) } });
    expect(res.status).toBe(201);
    const b = await res.json();
    expect(b.credited).toBe("14.2857"); // 10 / 0.7 = 14.285714.. truncated
    const bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("14.2857");
    expect(b.receipt).toMatch(/^rcp_/);
  });

  it("refuses to credit the same transaction twice", async () => {
    const res = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(1) } });
    expect(res.status).toBe(409);
  });

  it("refuses a transfer to another address or from another wallet", async () => {
    chain.add(h(2), { from: user.account.address, to: OTHER, value: 10_000_000n });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(2) } })).status).toBe(400);
    chain.add(h(3), { from: OTHER, to: TREASURY, value: 10_000_000n });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(3) } })).status).toBe(400);
  });

  it("refuses a fake token with the same Transfer event", async () => {
    chain.add(h(4), { from: user.account.address, to: TREASURY, value: 10_000_000n, token: OTHER });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(4) } })).status).toBe(400);
  });

  it("waits for confirmations and refuses failed transactions", async () => {
    chain.add(h(5), { from: user.account.address, to: TREASURY, value: 10_000_000n, block: 999n });
    const r = await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(5) } });
    expect(r.status).toBe(409);
    expect((await r.json()).error.code).toBe("not_confirmed");
    chain.add(h(6), { from: user.account.address, to: TREASURY, value: 10_000_000n, status: "reverted" });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(6) } })).status).toBe(400);
  });

  it("enforces the minimum deposit", async () => {
    chain.add(h(7), { from: user.account.address, to: TREASURY, value: 1_000_000n });
    expect((await t.req("/v1/deposits", { method: "POST", cookie: user.cookie, body: { txHash: h(7) } })).status).toBe(400);
  });

  it("queues a refund request and lets an admin reject it (credits come back)", async () => {
    const res = await t.req("/v1/refunds", { method: "POST", cookie: user.cookie, body: { credits: 4 } });
    expect(res.status).toBe(201);
    const r = await res.json();
    expect(r.usdc).toBeCloseTo(2.8);
    let bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("10.2857");
    expect((await t.req(`/v1/admin/withdrawals/${r.id}`, { method: "POST", cookie: user.cookie, body: { status: "rejected" } })).status).toBe(403);
    await t.ctx.deposits.resolveWithdrawal(r.id, { status: "rejected", note: "test" });
    bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("14.2857");
  });

  it("reports token payments as not launched", async () => {
    const r = await t.req("/v1/deposits/token", { method: "POST", cookie: user.cookie, body: {} });
    expect(r.status).toBe(409);
    expect((await r.json()).error.code).toBe("token_not_launched");
  });
});
