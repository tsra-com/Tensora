import { createHash } from "node:crypto";
import { err } from "./util.js";

const TYPES = ["ssh-ed25519", "ssh-rsa", "ecdsa-sha2-nistp256", "ecdsa-sha2-nistp384", "ecdsa-sha2-nistp521", "sk-ssh-ed25519@openssh.com", "sk-ecdsa-sha2-nistp256@openssh.com"];

/** Validate an OpenSSH public key line and return { publicKey, fingerprint } (SHA256, same as `ssh-keygen -lf`). */
export function parseSshPublicKey(input) {
  const line = String(input || "").trim();
  if (/PRIVATE KEY/.test(line)) throw err.badRequest("That is a PRIVATE key. Paste the .pub file instead and keep the private key secret.");
  const [type, b64, ...rest] = line.split(/\s+/);
  if (!TYPES.includes(type)) throw err.badRequest(`Unsupported key type. Use one of: ${TYPES.slice(0, 3).join(", ")}.`);
  if (!b64 || !/^[A-Za-z0-9+/]+={0,3}$/.test(b64)) throw err.badRequest("The key body is not valid base64.");
  const blob = Buffer.from(b64, "base64");
  // The blob starts with a length-prefixed copy of the key type.
  const n = blob.length >= 4 ? blob.readUInt32BE(0) : 0;
  if (n <= 0 || 4 + n > blob.length || blob.subarray(4, 4 + n).toString() !== type) throw err.badRequest("The key body does not match its type.");
  if (type === "ssh-rsa" && blob.length < 270) throw err.badRequest("RSA keys must be at least 2048 bits.");
  const fingerprint = "SHA256:" + createHash("sha256").update(blob).digest("base64").replace(/=+$/, "");
  const comment = rest.join(" ").slice(0, 100);
  return { publicKey: [type, b64, comment].filter(Boolean).join(" "), fingerprint, type };
}
