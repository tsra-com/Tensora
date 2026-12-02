import { test } from "node:test";
import assert from "node:assert/strict";
import { privateKeyToAccount } from "viem/accounts";
import { createAnchor } from "../integration/anchor.js";

test("anchor posts pending hours once and skips hours already onchain", async () => {
  const key = "0x" + "ab".repeat(32), me = privateKeyToAccount(key).address;
  const onchain = new Map(), writes = [];
  const pub = {
    readContract: async ({ functionName, args }) => functionName === "poster" ? me : [onchain.get(args[0]) || "0x" + "00".repeat(32), 0, 0n],
    waitForTransactionReceipt: async () => ({ status: "success" }),
  };
  const wallet = { writeContract: async ({ args }) => { onchain.set(args[0], args[1]); writes.push(args); return "0xtx" + writes.length; } };
  const rows = [{ id: 1, hour: "2026-12-02T10:00:00Z", root: "0x" + "11".repeat(32), count: 3, chain_tx: null },
                { id: 2, hour: "2026-12-02T11:00:00Z", root: "0x" + "22".repeat(32), count: 1, chain_tx: null }];
  onchain.set(BigInt(Date.parse(rows[1].hour) / 1000), rows[1].root); // hour 2 already posted
  const db = { query: async (sql, p) => sql.startsWith("SELECT") ? { rows: rows.filter((r) => !r.chain_tx) } : (rows.find((r) => r.id === p[1]).chain_tx = p[0], { rows: [] }) };
  const anchor = createAnchor({ db, log: () => {}, env: { RECEIPTS_CONTRACT: "0x" + "cd".repeat(20), RECEIPTS_POSTER_KEY: key }, clients: { pub, wallet } });
  const res = await anchor.postPending();
  assert.equal(writes.length, 1);
  assert.equal(res[0].tx, "0xtx1"); assert.equal(res[1].skipped, true);
  assert.equal(rows[0].chain_tx, "0xtx1"); assert.equal(rows[1].chain_tx, "already-posted");
  assert.equal((await anchor.postPending()).length, 0);
  assert.equal(createAnchor({ db, env: {} }), null);
});
