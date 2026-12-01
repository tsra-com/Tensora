// Runpod REST API v2 client.
// Docs (checked Dec 2026): https://docs.runpod.io/api-reference-v2/overview  (base https://api.runpod.io, paths under /v2)
// OpenAPI: https://api.runpod.io/v2/openapi.json
//   GET    /v2/catalog/gpus?include=AVAILABILITY&product=POD   -> { gpus: GpuType[] }  (price.secure / price.community USD/hr per GPU)
//   POST   /v2/pods            CreatePodRequest -> 201 Pod | 202 QueuedPod
//   GET    /v2/pods/{id}       -> Pod { status: PROVISIONING|STARTING|RUNNING|EXITED|ERROR|TERMINATED, cost (USD/hr), ssh{proxy,direct}, runtime{gpus[{util}]} }
//   POST   /v2/pods/{id}/action { action: start|stop|restart|terminate }
//   DELETE /v2/pods/{id}       terminate
//   DELETE /v2/queued-pods/{id} cancel a queued pod
//   Auth: "Authorization: Bearer <RUNPOD_API_KEY>"
// SSH: with startSsh=true the provisioner injects PUBLIC_KEY unless the request sets env.PUBLIC_KEY,
// so we pass the user's own public keys in env.PUBLIC_KEY. Jupyter: startJupyter=true + port 8888/http.
// Serverless (checked Dec 2026, same OpenAPI):
//   GET    /v2/catalog/gpus?product=SERVERLESS            -> GpuType[] with `pool` and price.serverless (USD/hr per GPU)
//   POST   /v2/serverless   CreateEndpointRequest {name, type:"QUEUE", image, env, gpu:{pools:[..], count}, workers:{min,max,idleTimeout},
//                            scaling:{type:"QUEUE_DELAY", queueDelay}}  -> Endpoint {id, requestUrls{run,runSync,status,...}}
//   GET    /v2/serverless/{id}   DELETE /v2/serverless/{id}
// Jobs (https://docs.runpod.io/serverless/endpoints/operation-reference), base RUNPOD_SERVERLESS_URL (https://api.runpod.ai):
//   POST /v2/{endpoint}/run {input} -> {id, status:"IN_QUEUE"}     POST /v2/{endpoint}/runsync {input} (waits up to 90 s)
//   GET  /v2/{endpoint}/status/{job} -> {id, status, delayTime(ms), executionTime(ms), output?, error?}
//   POST /v2/{endpoint}/cancel/{job}
import { err } from "../lib/util.js";

export function runpodClient(cfg, fetchImpl = fetch) {
  const configured = Boolean(cfg.RUNPOD_API_KEY);
  const base = cfg.RUNPOD_API_URL.replace(/\/$/, "");
  const slBase = (cfg.RUNPOD_SERVERLESS_URL || "https://api.runpod.ai").replace(/\/$/, "");
  async function call(method, path, body, baseUrl = base) {
    if (!configured) throw err.providerNotConfigured("Runpod");
    let res;
    try {
      res = await fetchImpl(baseUrl + path, {
        method,
        headers: { Authorization: `Bearer ${cfg.RUNPOD_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw err.provider("Runpod", "network error", { message: String(e.message || e) });
    }
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text.slice(0, 500) };
    }
    if (!res.ok) throw err.provider("Runpod", `${method} ${path} failed (${res.status})`, json);
    return { status: res.status, body: json };
  }
  return {
    configured,
    async listGpuTypes() {
      const r = await call("GET", "/v2/catalog/gpus?include=AVAILABILITY&product=POD");
      return r.body?.gpus ?? [];
    },
    /** @returns {Promise<{ queued: boolean, pod: any }>} */
    async createPod(req) {
      const r = await call("POST", "/v2/pods", req);
      return { queued: r.status === 202, pod: r.body };
    },
    async getPod(podId) {
      return (await call("GET", `/v2/pods/${encodeURIComponent(podId)}`)).body;
    },
    async action(podId, action) {
      return (await call("POST", `/v2/pods/${encodeURIComponent(podId)}/action`, { action })).body;
    },
    async terminate(podId) {
      await call("DELETE", `/v2/pods/${encodeURIComponent(podId)}`);
    },
    async cancelQueued(queuedId) {
      await call("DELETE", `/v2/queued-pods/${encodeURIComponent(queuedId)}`);
    },

    // ---- Serverless ----
    async listServerlessGpus() {
      const r = await call("GET", "/v2/catalog/gpus?product=SERVERLESS");
      return r.body?.gpus ?? r.body ?? [];
    },
    async createEndpoint(req) {
      return (await call("POST", "/v2/serverless", req)).body;
    },
    async getEndpoint(id) {
      return (await call("GET", `/v2/serverless/${encodeURIComponent(id)}`)).body;
    },
    async deleteEndpoint(id) {
      await call("DELETE", `/v2/serverless/${encodeURIComponent(id)}`);
    },
    async jobRun(endpointId, input) {
      return (await call("POST", `/v2/${encodeURIComponent(endpointId)}/run`, { input }, slBase)).body;
    },
    async jobRunSync(endpointId, input) {
      return (await call("POST", `/v2/${encodeURIComponent(endpointId)}/runsync`, { input }, slBase)).body;
    },
    async jobStatus(endpointId, jobId) {
      return (await call("GET", `/v2/${encodeURIComponent(endpointId)}/status/${encodeURIComponent(jobId)}`, undefined, slBase)).body;
    },
    async jobCancel(endpointId, jobId) {
      return (await call("POST", `/v2/${encodeURIComponent(endpointId)}/cancel/${encodeURIComponent(jobId)}`, undefined, slBase)).body;
    },
  };
}
