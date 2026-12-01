import { createHash, randomBytes } from "node:crypto";

export const MICRO = 1_000_000n; // micro-credits per credit

export class AppError extends Error {
  /** @param {number} status @param {string} code @param {string} message @param {any} [details] */
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const err = {
  badRequest: (m, d) => new AppError(400, "bad_request", m, d),
  unauthorized: (m = "Sign in or send an API key.") => new AppError(401, "unauthorized", m),
  forbidden: (m = "Not allowed.") => new AppError(403, "forbidden", m),
  notFound: (m = "Not found.") => new AppError(404, "not_found", m),
  conflict: (m, d) => new AppError(409, "conflict", m, d),
  insufficient: (need, have) =>
    new AppError(402, "insufficient_credits", "Not enough credits. Top up in Billing.", { need: fmtCredits(need), have: fmtCredits(have) }),
  providerNotConfigured: (p) =>
    new AppError(503, "provider_not_configured", `${p} is not configured on this server yet. The operator must set its API key.`),
  tokenNotLaunched: (sym) => new AppError(409, "token_not_launched", `$${sym} has not launched yet. Token features turn on once the contract address is set.`),
  provider: (p, m, d) => new AppError(502, "provider_error", `${p}: ${m}`, d),
};

export const id = (prefix, bytes = 12) => `${prefix}_${randomBytes(bytes).toString("base64url")}`;
export const sha256hex = (s) => createHash("sha256").update(s).digest("hex");

/** Deterministic JSON: object keys sorted recursively, no whitespace. */
export function canonicalJson(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(v)
    .filter((k) => v[k] !== undefined)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalJson(v[k])}`)
    .join(",")}}`;
}

/** BIGINT from pg (string), PGlite (number|bigint) or JS. */
export const big = (x) => (x === null || x === undefined ? 0n : typeof x === "bigint" ? x : BigInt(String(x).split(".")[0]));

/** micro-credits -> "12.3456" (truncated to 4 decimals, never rounded up) */
export function fmtCredits(micro) {
  const m = big(micro);
  const neg = m < 0n;
  const a = neg ? -m : m;
  const whole = a / MICRO;
  const frac = ((a % MICRO) / 100n).toString().padStart(4, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}
/** decimal credits (number|string) -> micro-credits, truncating extra precision */
export function toMicro(credits) {
  const s = String(credits);
  if (!/^\d+(\.\d+)?$/.test(s)) throw err.badRequest("Invalid credit amount.");
  const [w, f = ""] = s.split(".");
  return BigInt(w) * MICRO + BigInt((f + "000000").slice(0, 6));
}

export const isAddress = (a) => typeof a === "string" && /^0x[0-9a-fA-F]{40}$/.test(a);
export const nowSec = () => Math.floor(Date.now() / 1000);
