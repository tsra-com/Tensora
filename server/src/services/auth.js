// Sign-In With Ethereum (EIP-4361) + session JWT cookie + API keys.
import { generateSiweNonce, parseSiweMessage, validateSiweMessage, createSiweMessage } from "viem/siwe";
import { verifyMessage, getAddress } from "viem";
import { SignJWT, jwtVerify } from "jose";
import { randomBytes } from "node:crypto";
import { err, sha256hex } from "../lib/util.js";

export const SESSION_COOKIE = "tensora_session";
export const KEY_PREFIX = "tsra_live_";

export function authService({ db, cfg, chainClient }) {
  const secret = new TextEncoder().encode(cfg.SESSION_SECRET);
  const domain = new URL(cfg.PUBLIC_URL).host;

  /** New single-use nonce. With `address`, also returns a ready-to-sign EIP-4361 message (checksummed address),
   *  so browsers do not need a SIWE/keccak library. */
  async function nonce(address) {
    const n = generateSiweNonce();
    await db.query("INSERT INTO siwe_nonces(nonce, expires_at) VALUES ($1, now() + interval '10 minutes')", [n]);
    await db.query("DELETE FROM siwe_nonces WHERE expires_at < now() - interval '1 day'");
    const out = { nonce: n, domain, uri: cfg.PUBLIC_URL, chainId: cfg.CHAIN_ID, statement: `Sign in to ${cfg.BRAND_NAME}. This request costs no gas and moves no funds.` };
    if (address) {
      let checksummed;
      try { checksummed = getAddress(address); } catch { throw err.badRequest("address is not a valid EVM address"); }
      out.message = createSiweMessage({ address: checksummed, chainId: out.chainId, domain, nonce: n, uri: out.uri, version: "1", statement: out.statement, issuedAt: new Date() });
    }
    return out;
  }

  /** Verify a signed SIWE message, create the user if new, return a session token. */
  async function verify(message, signature, { allowedDomains = [domain] } = {}) {
    let fields;
    try {
      fields = parseSiweMessage(message);
    } catch {
      throw err.badRequest("Malformed SIWE message.");
    }
    if (!fields.address || !fields.nonce) throw err.badRequest("SIWE message is missing address or nonce.");
    if (!allowedDomains.includes(fields.domain)) throw err.unauthorized(`SIWE domain must be ${allowedDomains.join(" or ")}.`);
    if (!validateSiweMessage({ message: fields, time: new Date() })) throw err.unauthorized("SIWE message is expired or not yet valid.");
    // Claim the nonce atomically so a signature cannot be replayed.
    const claimed = await db.query("UPDATE siwe_nonces SET used_at=now() WHERE nonce=$1 AND used_at IS NULL AND expires_at > now() RETURNING nonce", [fields.nonce]);
    if (!claimed.rows.length) throw err.unauthorized("Unknown, expired, or already used nonce. Request a new one.");
    let ok = false;
    try {
      ok = await verifyMessage({ address: fields.address, message, signature });
    } catch {
      ok = false;
    }
    // Smart-contract wallets (EIP-1271/6492) need an RPC call.
    if (!ok && chainClient) {
      try {
        ok = await chainClient.verifyMessage({ address: fields.address, message, signature });
      } catch {
        ok = false;
      }
    }
    if (!ok) throw err.unauthorized("Signature does not match the address.");
    const address = getAddress(fields.address).toLowerCase();
    const { rows } = await db.query(
      "INSERT INTO users(address) VALUES ($1) ON CONFLICT (address) DO UPDATE SET address=EXCLUDED.address RETURNING id, address, created_at",
      [address],
    );
    const user = rows[0];
    const token = await new SignJWT({ uid: String(user.id), addr: address })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime(`${cfg.SESSION_TTL_HOURS}h`)
      .setIssuer(cfg.BRAND_NAME.toLowerCase())
      .sign(secret);
    return { user, token };
  }

  async function readSession(token) {
    try {
      const { payload } = await jwtVerify(token, secret, { issuer: cfg.BRAND_NAME.toLowerCase() });
      return { uid: payload.uid, address: payload.addr };
    } catch {
      return null;
    }
  }

  async function createKey(uid, { name, dailyCap = null, totalCap = null }) {
    const raw = KEY_PREFIX + randomBytes(24).toString("base64url");
    const { rows } = await db.query(
      `INSERT INTO api_keys(user_id, name, prefix, key_hash, daily_cap, total_cap) VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, name, prefix, daily_cap, total_cap, killed, created_at`,
      [uid, name, raw.slice(0, KEY_PREFIX.length + 6), sha256hex(raw), dailyCap?.toString() ?? null, totalCap?.toString() ?? null],
    );
    return { key: raw, ...rows[0] };
  }

  async function readKey(raw) {
    if (!raw?.startsWith(KEY_PREFIX)) return null;
    const { rows } = await db.query(
      `SELECT k.id, k.user_id, k.killed, u.address FROM api_keys k JOIN users u ON u.id=k.user_id
       WHERE k.key_hash=$1 AND k.revoked_at IS NULL`,
      [sha256hex(raw)],
    );
    if (!rows[0]) return null;
    db.query("UPDATE api_keys SET last_used_at=now() WHERE id=$1", [rows[0].id]).catch(() => {});
    return { uid: String(rows[0].user_id), address: rows[0].address, apiKeyId: String(rows[0].id), killed: rows[0].killed };
  }

  return { nonce, verify, readSession, createKey, readKey, domain };
}
