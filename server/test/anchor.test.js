// Receipt roots go onchain: config, the treasury guard, posting pending roots, and /v1/config.
import { describe, it, expect } from "vitest";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { loadConfig } from "../src/config.js";
import { createAnchor } from "../src/services/anchor.js";
import { createReceipt, sealHours } from "../src/services/receipts.js";
import { setup } from "./helpers.js";

const CONTRACT = "0x00000000000000000000000000000000000000c1";
const ZERO = "0x" + "00".repeat(32);

function fakeChain(poster) {
  const posted = new Map();
  const pub = {
    readContract: async ({ functionName, args }) => functionName === "poster" ? poster : (posted.get(args[0]) || [ZERO, 0, 0n]),
    waitForTransactionReceipt: async () => ({ status: "success" }),
  };
  let n = 0;
  const wallet = {
    writeContract: async ({ args }) => { posted.set(args[0], [args[1], args[2], 1n]); n++; return "0x" + String(n).padStart(64, "0"); },
  };
  return { pub, wallet, posted };
}

describe("receipt roots onchain", () => {
  it("rejects a malformed poster key and enables anchoring only with contract + key", () => {
    const base = { NODE_ENV: "test", SESSION_SECRET: "x".repeat(40) };
    expect(() => loadConfig({ ...base, RECEIPTS_POSTER_KEY: "abc" })).toThrow(/RECEIPTS_POSTER_KEY/);
    expect(loadConfig({ ...base, RECEIPTS_CONTRACT: CONTRACT }).anchorEnabled).toBe(false);
    expect(loadConfig({ ...base, RECEIPTS_CONTRACT: CONTRACT, RECEIPTS_POSTER_KEY: generatePrivateKey() }).anchorEnabled).toBe(true);
  });

  it("refuses the treasury key as poster", () => {
    const key = generatePrivateKey();
    const treasury = privateKeyToAccount(key).address;
    expect(() => createAnchor({ db: {}, env: { RECEIPTS_CONTRACT: CONTRACT, RECEIPTS_POSTER_KEY: key, TREASURY_ADDRESS: treasury.toLowerCase() } })).toThrow(/treasury/);
  });

  it("posts each sealed hour once, stores the tx, and shows it in stats and config", async () => {
    const t = await setup();
    const key = generatePrivateKey();
    const chain = fakeChain(privateKeyToAccount(key).address);
    const anchor = createAnchor({ db: t.db, log: () => {}, env: { RECEIPTS_CONTRACT: CONTRACT, RECEIPTS_POSTER_KEY: key }, clients: chain });
    t.ctx.anchor = anchor;

    await t.db.tx((q) => createReceipt(q, { kind: "test", body: { n: "1" } }));
    await t.db.tx((q) => createReceipt(q, { kind: "test", body: { n: "2" } }));
    const sealed = await sealHours(t.db, { now: new Date(Date.now() + 3600e3) });
    expect(sealed).toHaveLength(1);

    const done = await anchor.postPending();
    expect(done).toHaveLength(1);
    expect(done[0].tx).toMatch(/^0x[0-9a-f]{64}$/);
    expect(chain.posted.size).toBe(1);
    const [onchainRoot, count] = [...chain.posted.values()][0];
    expect(onchainRoot).toBe(sealed[0].root);
    expect(count).toBe(2);

    expect(await anchor.postPending()).toHaveLength(0); // nothing left; never posts twice
    const stats = await (await t.req("/v1/stats")).json();
    expect(stats.latestRoots[0].tx).toBe(done[0].tx);
    const cfg = await (await t.req("/v1/config")).json();
    expect(cfg.receipts).toEqual({ contract: null, onchain: true });
  });

  it("refuses to post with a key that is not the contract's poster", async () => {
    const t = await setup();
    const chain = fakeChain("0x00000000000000000000000000000000000000b0");
    const anchor = createAnchor({ db: t.db, env: { RECEIPTS_CONTRACT: CONTRACT, RECEIPTS_POSTER_KEY: generatePrivateKey() }, clients: chain });
    await expect(anchor.postPending()).rejects.toThrow(/not the contract's poster/);
  });
});
