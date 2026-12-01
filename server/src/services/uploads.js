// User uploads: an image the user wants to turn into a 3D asset or a video. We validate it here
// (type by magic bytes, size) and store it on fal storage, then hand back the https URL to use as image_url.
import { createHash } from "node:crypto";
import { err, id, AppError } from "../lib/util.js";

/** Detect png / jpeg / webp from the first bytes. Never trust the client's Content-Type. */
export function sniffImage(buf) {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a)
    return { type: "image/png", ext: "png" };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

export function uploadsService({ db, cfg, fal }) {
  const maxBytes = Math.floor(cfg.UPLOAD_MAX_MB * 1024 * 1024);

  /** @param {number} uid @param {Buffer} buf */
  async function create(uid, buf) {
    if (!fal.configured) throw err.providerNotConfigured("fal.ai");
    if (!buf?.length) throw err.badRequest("Send the image bytes as the request body.");
    if (buf.length > maxBytes) throw new AppError(413, "too_large", `Images are limited to ${cfg.UPLOAD_MAX_MB} MB.`);
    const kind = sniffImage(buf);
    if (!kind) throw new AppError(415, "unsupported_type", "Only PNG, JPEG and WebP images are accepted.");
    const uidStr = id("upl", 10);
    const url = await fal.upload(buf, kind.type, `${uidStr}.${kind.ext}`);
    if (!/^https:\/\//.test(url)) throw err.provider("fal.ai", "upload returned a non-https URL");
    const sha = createHash("sha256").update(buf).digest("hex");
    await db.query("INSERT INTO uploads(id, user_id, content_type, bytes, sha256, url) VALUES ($1,$2,$3,$4,$5,$6)", [uidStr, uid, kind.type, buf.length, sha, url]);
    return { id: uidStr, url, contentType: kind.type, bytes: buf.length };
  }

  async function list(uid) {
    const { rows } = await db.query("SELECT id, url, content_type, bytes, created_at FROM uploads WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50", [uid]);
    return rows.map((r) => ({ id: r.id, url: r.url, contentType: r.content_type, bytes: Number(r.bytes), createdAt: new Date(r.created_at).toISOString() }));
  }

  return { create, list, maxBytes };
}
