// fal.ai Queue API client.
// Docs (checked Dec 2026):
//   Submit:  https://fal.ai/docs/api-reference/inference-api/queue/submit      POST https://queue.fal.run/{model_id}
//   Status:  https://fal.ai/docs/api-reference/inference-api/queue/status      GET  {status_url}  -> { status: IN_QUEUE|IN_PROGRESS|COMPLETED, error? }
//   Result:  https://fal.ai/docs/api-reference/inference-api/queue/result      GET  {response_url} -> model output (or the model's error status)
//   Cancel:  https://fal.ai/docs/api-reference/inference-api/queue/cancel      PUT  {cancel_url}
//   Auth:    header "Authorization: Key $FAL_KEY"
//   Webhook: ?fal_webhook=<url> on submit; payload { request_id, status: OK|ERROR, payload, error }
// We always use the status_url/response_url returned by submit, because model ids with sub-paths
// (e.g. fal-ai/flux/schnell) use only owner/app in the request URLs.
import { err } from "../lib/util.js";

export function falClient(cfg, fetchImpl = fetch) {
  const configured = Boolean(cfg.FAL_KEY);
  const headers = () => ({ Authorization: `Key ${cfg.FAL_KEY}`, "Content-Type": "application/json" });
  const need = () => {
    if (!configured) throw err.providerNotConfigured("fal.ai");
  };
  async function call(url, init) {
    let res;
    try {
      res = await fetchImpl(url, { ...init, headers: headers() });
    } catch (e) {
      throw err.provider("fal.ai", "network error", { message: String(e.message || e) });
    }
    const text = await res.text();
    let body;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = { raw: text.slice(0, 500) };
    }
    return { status: res.status, ok: res.ok, body };
  }
  return {
    configured,
    /** @returns {Promise<{request_id:string,status_url:string,response_url:string,cancel_url:string}>} */
    async submit(modelId, input, webhookUrl) {
      need();
      const u = new URL(`${cfg.FAL_QUEUE_URL.replace(/\/$/, "")}/${modelId}`);
      if (webhookUrl) u.searchParams.set("fal_webhook", webhookUrl);
      const r = await call(u.toString(), { method: "POST", body: JSON.stringify(input) });
      if (!r.ok || !r.body?.request_id) throw err.provider("fal.ai", `submit failed (${r.status})`, r.body);
      return r.body;
    },
    async status(statusUrl) {
      need();
      const r = await call(statusUrl, { method: "GET" });
      if (!r.ok) throw err.provider("fal.ai", `status failed (${r.status})`, r.body);
      return r.body;
    },
    /** Returns { ok, status, body }; ok=false means the model failed (do not charge). */
    async result(responseUrl) {
      need();
      return call(responseUrl, { method: "GET" });
    },
    async cancel(cancelUrl) {
      need();
      return call(cancelUrl, { method: "PUT" });
    },
    /**
     * Upload a file to fal storage and return its public https URL.
     * Same two-step flow as the official @fal-ai/client (v1.11.0, src/storage.js):
     *   1. POST {FAL_REST_URL}/storage/upload/initiate?storage_type=fal-cdn-v3  { content_type, file_name }
     *      with "Authorization: Key $FAL_KEY"  ->  { upload_url, file_url }
     *   2. PUT bytes to upload_url with the same Content-Type.
     * Files up to 90 MB use this single-shot flow (multipart is only for larger files).
     */
    async upload(bytes, contentType, fileName) {
      need();
      const init = await call(`${cfg.FAL_REST_URL.replace(/\/$/, "")}/storage/upload/initiate?storage_type=fal-cdn-v3`, {
        method: "POST",
        body: JSON.stringify({ content_type: contentType, file_name: fileName }),
      });
      if (!init.ok || !init.body?.upload_url || !init.body?.file_url) throw err.provider("fal.ai", `upload initiate failed (${init.status})`, init.body);
      let put;
      try {
        put = await fetchImpl(init.body.upload_url, { method: "PUT", body: bytes, headers: { "Content-Type": contentType } });
      } catch (e) {
        throw err.provider("fal.ai", "upload network error", { message: String(e.message || e) });
      }
      if (!put.ok) throw err.provider("fal.ai", `upload failed (${put.status})`);
      return init.body.file_url;
    },
  };
}

/** Collect every media URL in a fal model output (images[].url, video.url, audio.url, model_mesh.url, ...). */
export function extractUrls(out) {
  const urls = [];
  const walk = (v) => {
    if (!v) return;
    if (typeof v === "string") {
      if (/^https?:\/\//.test(v)) urls.push(v);
      return;
    }
    if (Array.isArray(v)) return v.forEach(walk);
    if (typeof v === "object") {
      if (typeof v.url === "string" && /^https?:\/\//.test(v.url)) urls.push(v.url);
      for (const [k, x] of Object.entries(v)) if (k !== "url") walk(x);
    }
  };
  walk(out);
  return [...new Set(urls)];
}
