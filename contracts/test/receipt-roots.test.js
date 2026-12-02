// Runs ReceiptRoots in an in-memory EVM (@ethereumjs/vm) and checks it against proofs built with
// @openzeppelin/merkle-tree exactly like server/src/services/receipts.js does.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { VM } from "@ethereumjs/vm";
import { Common, Chain, Hardfork } from "@ethereumjs/common";
import { Address, Account, hexToBytes, bytesToHex } from "@ethereumjs/util";
import { encodeFunctionData, decodeFunctionResult, encodeDeployData, decodeErrorResult } from "viem";
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";

const art = JSON.parse(fs.readFileSync(new URL("../out/ReceiptRoots.json", import.meta.url)));
const { abi } = art;
const addr = (n) => new Address(hexToBytes("0x" + n.toString(16).padStart(40, "0")));
const OWNER = addr(0xa1), POSTER = addr(0xb2), OTHER = addr(0xc3), NEWOWNER = addr(0xd4);

async function setup() {
  const common = new Common({ chain: Chain.Mainnet, hardfork: Hardfork.Cancun });
  const vm = await VM.create({ common });
  for (const a of [OWNER, POSTER, OTHER, NEWOWNER]) await vm.stateManager.putAccount(a, new Account(0n, 10n ** 20n));
  const data = encodeDeployData({ abi, bytecode: art.bytecode, args: [OWNER.toString(), POSTER.toString()] });
  const res = await vm.evm.runCall({ caller: OWNER, data: hexToBytes(data), gasLimit: 5_000_000n });
  assert.equal(res.execResult.exceptionError, undefined, "deploy failed");
  const at = res.createdAddress;
  let ts = 1_765_000_000n;
  async function call(from, fn, args = []) {
    const r = await vm.evm.runCall({ caller: from, to: at, data: hexToBytes(encodeFunctionData({ abi, functionName: fn, args })), gasLimit: 1_000_000n, block: { header: { timestamp: ts++ } } });
    const ret = bytesToHex(r.execResult.returnValue);
    if (r.execResult.exceptionError) {
      let name = "revert"; try { name = decodeErrorResult({ abi, data: ret }).errorName; } catch {}
      return { ok: false, error: name };
    }
    let value; try { value = decodeFunctionResult({ abi, functionName: fn, data: ret }); } catch {}
    return { ok: true, value, logs: r.execResult.logs || [] };
  }
  return { call };
}

const sha = (s) => "0x" + createHash("sha256").update(s).digest("hex");
const HOUR = 1_765_000_800n - (1_765_000_800n % 3600n);

test("poster posts one root per hour; duplicates and misaligned hours are rejected", async () => {
  const { call } = await setup();
  const root = "0x" + "11".repeat(32);
  const r = await call(POSTER, "postRoot", [HOUR, root, 3]);
  assert.ok(r.ok); assert.equal(r.logs.length, 1);
  const [got, count, postedAt] = (await call(OTHER, "rootOf", [HOUR])).value;
  assert.equal(got, root); assert.equal(count, 3); assert.ok(postedAt > 0n);
  assert.equal((await call(POSTER, "postRoot", [HOUR, "0x" + "22".repeat(32), 1])).error, "AlreadyPosted");
  assert.equal((await call(POSTER, "postRoot", [HOUR + 1n, root, 1])).error, "NotHourAligned");
  assert.equal((await call(POSTER, "postRoot", [HOUR + 3600n, "0x" + "00".repeat(32), 1])).error, "ZeroRoot");
});

test("only the poster can post; only the owner can change the poster", async () => {
  const { call } = await setup();
  assert.equal((await call(OTHER, "postRoot", [HOUR, "0x" + "11".repeat(32), 1])).error, "NotPoster");
  assert.equal((await call(OTHER, "setPoster", [OTHER.toString()])).error, "NotOwner");
  assert.ok((await call(OWNER, "setPoster", [OTHER.toString()])).ok);
  assert.ok((await call(OTHER, "postRoot", [HOUR, "0x" + "11".repeat(32), 1])).ok);
  assert.equal((await call(POSTER, "postRoot", [HOUR + 3600n, "0x" + "11".repeat(32), 1])).error, "NotPoster");
});

test("two-step ownership transfer", async () => {
  const { call } = await setup();
  assert.equal((await call(OTHER, "transferOwnership", [OTHER.toString()])).error, "NotOwner");
  assert.ok((await call(OWNER, "transferOwnership", [NEWOWNER.toString()])).ok);
  assert.equal((await call(OWNER, "owner")).value.toLowerCase(), OWNER.toString());
  assert.equal((await call(OTHER, "acceptOwnership")).error, "NotPendingOwner");
  assert.ok((await call(NEWOWNER, "acceptOwnership")).ok);
  assert.equal((await call(OTHER, "owner")).value.toLowerCase(), NEWOWNER.toString());
  assert.equal((await call(OWNER, "setPoster", [OTHER.toString()])).error, "NotOwner");
});

test("verify() accepts real server proofs and rejects tampered leaves", async () => {
  const { call } = await setup();
  // same as the server: leaf value = sha256(canonical JSON), tree = StandardMerkleTree over ["bytes32"]
  const values = ['{"id":"rcp_1","kind":"deposit"}', '{"id":"rcp_2","kind":"output"}', '{"id":"rcp_3","kind":"gpu"}', '{"id":"rcp_4","kind":"gpu"}', '{"id":"rcp_5","kind":"output"}'].map(sha);
  const tree = StandardMerkleTree.of(values.map((v) => [v]), ["bytes32"]);
  assert.ok((await call(POSTER, "postRoot", [HOUR, tree.root, values.length])).ok);
  for (const [i, [v]] of tree.entries()) {
    assert.equal((await call(OTHER, "verify", [v, tree.getProof(i), HOUR])).value, true, "leaf " + i);
  }
  const tampered = sha('{"id":"rcp_2","kind":"output","credits":"999"}');
  assert.equal((await call(OTHER, "verify", [tampered, tree.getProof(1), HOUR])).value, false);
  assert.equal((await call(OTHER, "verify", [values[0], tree.getProof(1), HOUR])).value, false);
  assert.equal((await call(OTHER, "verify", [values[0], tree.getProof(0), HOUR + 3600n])).value, false, "no root for that hour");
});
