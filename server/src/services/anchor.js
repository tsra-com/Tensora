// Posts sealed receipt roots to the ReceiptRoots contract on Elysium. Runs from the receipts job
// (src/jobs.js) right after sealing. Same module as contracts/integration/anchor.js, which its tests cover.
//
// Environment:
//   RECEIPTS_CONTRACT          address of the deployed ReceiptRoots contract
//   RECEIPTS_POSTER_KEY        0x private key of a DEDICATED poster wallet (never the treasury, never the owner)
//   CHAIN_RPC_URL, CHAIN_ID    the chain (Elysium mainnet: https://rpc.elysium.kinetiq.xyz, 99901)
//
// Risks: the poster key lives on the server, so treat it as a hot wallet. Keep only a small HYPE balance on it
// for gas. If it leaks, the worst an attacker can do is post a wrong root for an hour that is not yet posted and
// burn its gas; the owner can rotate the poster with setPoster(). It can never move user funds.
import { createPublicClient, createWalletClient, defineChain, http, isAddress, getAddress } from "viem";
import { privateKeyToAccount } from "viem/accounts";

export const RECEIPT_ROOTS_ABI = [
  { type: "function", name: "postRoot", stateMutability: "nonpayable", inputs: [{ name: "hourStart", type: "uint64" }, { name: "root", type: "bytes32" }, { name: "count", type: "uint32" }], outputs: [] },
  { type: "function", name: "rootOf", stateMutability: "view", inputs: [{ name: "hourStart", type: "uint64" }], outputs: [{ name: "root", type: "bytes32" }, { name: "count", type: "uint32" }, { name: "postedAt", type: "uint64" }] },
  { type: "function", name: "poster", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
];
const ZERO = "0x" + "00".repeat(32);

/** Returns null when RECEIPTS_CONTRACT or RECEIPTS_POSTER_KEY is missing, so the caller can skip quietly. */
export function createAnchor({ db, log = console.log, env = process.env, clients } = {}) {
  const contract = env.RECEIPTS_CONTRACT, key = env.RECEIPTS_POSTER_KEY;
  if (!contract || !key) return null;
  if (!isAddress(contract)) throw new Error("RECEIPTS_CONTRACT is not a valid address");
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error("RECEIPTS_POSTER_KEY must be a 0x-prefixed 32-byte hex key");
  const chain = defineChain({
    id: Number(env.CHAIN_ID || 99901), name: env.CHAIN_NAME || "Elysium",
    nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
    rpcUrls: { default: { http: [env.CHAIN_RPC_URL || "https://rpc.elysium.kinetiq.xyz"] } },
  });
  const account = privateKeyToAccount(key);
  // The poster must be a dedicated wallet: never the treasury that holds user deposits.
  if (env.TREASURY_ADDRESS && account.address.toLowerCase() === String(env.TREASURY_ADDRESS).toLowerCase())
    throw new Error("RECEIPTS_POSTER_KEY belongs to the treasury. Use a new, dedicated poster wallet.");
  const pub = clients?.pub || createPublicClient({ chain, transport: http() });
  const wallet = clients?.wallet || createWalletClient({ chain, account, transport: http() });
  const address = getAddress(contract);

  /** Post one sealed hour. Idempotent: skips when the contract already has a root for that hour. */
  async function postHour({ hour, root, count }) {
    const hourStart = BigInt(Math.floor(new Date(hour).getTime() / 1000));
    if (hourStart % 3600n !== 0n) throw new Error(`hour ${hour} is not aligned to a UTC hour`);
    const [onchain] = await pub.readContract({ address, abi: RECEIPT_ROOTS_ABI, functionName: "rootOf", args: [hourStart] });
    if (onchain !== ZERO) {
      if (onchain.toLowerCase() !== root.toLowerCase()) log(`[anchor] WARNING: contract root for ${hour} differs from the database (${onchain} vs ${root})`);
      return { hour, skipped: true, root: onchain };
    }
    const hash = await wallet.writeContract({ address, abi: RECEIPT_ROOTS_ABI, functionName: "postRoot", args: [hourStart, root, count], account, chain });
    const receipt = await pub.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`postRoot reverted for ${hour}: ${hash}`);
    return { hour, tx: hash };
  }

  /** Post every sealed root that has no chain_tx yet, oldest first, and store the transaction hash. */
  async function postPending({ limit = 24 } = {}) {
    const poster = await pub.readContract({ address, abi: RECEIPT_ROOTS_ABI, functionName: "poster" });
    if (getAddress(poster) !== account.address) throw new Error(`this key (${account.address}) is not the contract's poster (${poster})`);
    const { rows } = await db.query("SELECT id, hour, root, count FROM receipt_roots WHERE chain_tx IS NULL ORDER BY hour ASC LIMIT $1", [limit]);
    const done = [];
    for (const r of rows) {
      const res = await postHour(r);
      const tx = res.tx || "already-posted";
      await db.query("UPDATE receipt_roots SET chain_tx=$1 WHERE id=$2 AND chain_tx IS NULL", [tx, r.id]);
      log(`[anchor] ${new Date(r.hour).toISOString()} ${res.skipped ? "already onchain" : "posted " + res.tx}`);
      done.push(res);
    }
    return done;
  }

  return { address, poster: account.address, postHour, postPending };
}
