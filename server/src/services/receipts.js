// Receipts: one per charge or deposit. Leaf = sha256(canonical JSON body).
// Every UTC hour the leaves are sealed into an OpenZeppelin StandardMerkleTree over ["bytes32"],
// so a root can later be verified onchain with OpenZeppelin MerkleProof
// (leaf = keccak256(bytes.concat(keccak256(abi.encode(leafSha256))))).
import { StandardMerkleTree } from "@openzeppelin/merkle-tree";
import { canonicalJson, sha256hex, id } from "../lib/util.js";

export const hourOf = (d = new Date()) => {
  const h = new Date(d);
  h.setUTCMinutes(0, 0, 0);
  return h;
};

/** Create a receipt inside a transaction. body must be JSON-safe (use strings for bigints). */
export async function createReceipt(q, { userId, kind, body }) {
  const rid = id("rcp", 10);
  const at = new Date();
  const full = { v: 1, id: rid, kind, issuedAt: at.toISOString(), ...body };
  const leaf = "0x" + sha256hex(canonicalJson(full));
  await q.query("INSERT INTO receipts(id, user_id, kind, body, leaf, hour) VALUES ($1,$2,$3,$4,$5,$6)", [
    rid, userId ?? null, kind, JSON.stringify(full), leaf, hourOf(at).toISOString(),
  ]);
  return { id: rid, leaf, body: full };
}

/** Seal every complete hour that has unsealed receipts. Returns the roots created. */
export async function sealHours(db, { now = new Date(), log = () => {} } = {}) {
  const current = hourOf(now).toISOString();
  const { rows: hours } = await db.query("SELECT DISTINCT hour FROM receipts WHERE root_id IS NULL AND hour < $1 ORDER BY hour", [current]);
  const out = [];
  for (const { hour } of hours) {
    const res = await db.tx(async (q) => {
      const { rows } = await q.query("SELECT id, leaf FROM receipts WHERE hour=$1 AND root_id IS NULL ORDER BY id", [hour]);
      if (!rows.length) return null;
      const tree = StandardMerkleTree.of(rows.map((r) => [r.leaf]), ["bytes32"]);
      const ins = await q.query(
        `INSERT INTO receipt_roots(hour, root, count, tree) VALUES ($1,$2,$3,$4)
         ON CONFLICT (hour) DO NOTHING RETURNING id`,
        [hour, tree.root, rows.length, JSON.stringify(tree.dump())],
      );
      if (!ins.rows.length) return null; // late receipts for an already sealed hour are re-bucketed below
      const rootId = ins.rows[0].id;
      for (const [i, [leaf]] of tree.entries()) {
        await q.query("UPDATE receipts SET root_id=$1, proof=$2 WHERE id=$3", [rootId, JSON.stringify(tree.getProof(i)), rows.find((r) => r.leaf === leaf && !r._used && (r._used = true)).id]);
      }
      return { hour, root: tree.root, count: rows.length };
    });
    if (res) {
      out.push(res);
      log(`sealed ${res.count} receipts for ${new Date(res.hour).toISOString()} root ${res.root}`);
      // TODO(phase 2): when RECEIPTS_CONTRACT is set, post the root onchain and store chain_tx.
    } else {
      // An hour that already has a root but got late receipts: move them to the current hour.
      await db.query("UPDATE receipts SET hour=$1 WHERE hour=$2 AND root_id IS NULL", [current, hour]);
    }
  }
  return out;
}

export async function getReceipt(db, rid) {
  const { rows } = await db.query(
    `SELECT r.id, r.kind, r.body, r.leaf, r.proof, r.hour, rr.root, rr.chain_tx
     FROM receipts r LEFT JOIN receipt_roots rr ON rr.id=r.root_id WHERE r.id=$1`,
    [rid],
  );
  return rows[0] || null;
}

/** Verify a receipt body (or leaf) against a root with its proof. */
export function verifyReceipt({ body, leaf, proof, root }) {
  const computed = body ? "0x" + sha256hex(canonicalJson(typeof body === "string" ? JSON.parse(body) : body)) : leaf;
  if (leaf && computed !== leaf) return { valid: false, reason: "body_does_not_match_leaf", leaf: computed };
  if (!proof || !root) return { valid: false, reason: "not_sealed_yet", leaf: computed };
  const ok = StandardMerkleTree.verify(root, ["bytes32"], [computed], proof);
  return { valid: ok, reason: ok ? undefined : "invalid_proof", leaf: computed };
}
