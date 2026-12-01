import { describe, it, expect, beforeAll } from "vitest";
import { setup, login, fund, fakeFetch, SSH_ED25519 } from "./helpers.js";

function runpodMock(s) {
  return fakeFetch(
    [
      ["GET", /\/v2\/catalog\/gpus/, () => ({ body: { gpus: [
        { id: "NVIDIA GeForce RTX 4090", name: "RTX 4090", memory: 24, manufacturer: "NVIDIA", secure: true, community: true, price: { secure: 0.69, community: 0.34 }, maxCount: {}, availability: "HIGH" },
        { id: "NVIDIA H100 80GB HBM3", name: "H100 SXM", memory: 80, manufacturer: "NVIDIA", secure: true, community: false, price: { secure: 2.69, community: 0 }, maxCount: {}, availability: "LOW" },
      ] } })],
      ["POST", /\/v2\/pods$/, (_u, body) => {
        s.created.push(body);
        if (s.queueNext) return { status: 202, body: { id: "queued-1", status: "WAITING" } };
        s.pod = { id: "pod-1", status: "PROVISIONING", cost: 0.69, ssh: null, runtime: null };
        return { status: 201, body: s.pod };
      }],
      ["GET", /\/v2\/pods\/pod-1$/, () => ({ body: s.pod })],
      ["POST", /\/v2\/pods\/pod-1\/action$/, (_u, body) => {
        s.actions.push(body.action);
        s.pod = { ...s.pod, status: body.action === "stop" ? "EXITED" : "STARTING" };
        return { body: s.pod };
      }],
      ["DELETE", /\/v2\/pods\/pod-1$/, () => {
        s.actions.push("delete");
        return { status: 204 };
      }],
      ["DELETE", /\/v2\/queued-pods\/queued-1$/, () => {
        s.actions.push("cancel-queued");
        return { status: 204 };
      }],
    ],
    s.calls,
  );
}

describe("GPU rental via Runpod", () => {
  let t, user, s;
  beforeAll(async () => {
    s = { created: [], actions: [], calls: [], pod: null };
    t = await setup({ env: { RUNPOD_API_KEY: "rp-test", GPU_MARKUP: "1.6", POD_MIN_PREPAID_MIN: "10", POD_IDLE_STOP_MIN: "30" }, fetch: runpodMock(s) });
    user = await login(t);
  });

  it("lists GPUs with marked-up credit prices and live availability", async () => {
    const { gpus } = await (await t.req("/v1/gpus")).json();
    expect(gpus[0]).toMatchObject({ name: "RTX 4090", creditsPerHour: 1.104, availability: "HIGH" });
    expect(s.calls[0].headers.Authorization).toBe("Bearer rp-test");
  });

  it("requires enough credits and an SSH key", async () => {
    expect((await t.req("/v1/instances", { method: "POST", cookie: user.cookie, body: { gpu: "NVIDIA GeForce RTX 4090" } })).status).toBe(402);
    await fund(t, user.uid, "1");
    expect((await t.req("/v1/instances", { method: "POST", cookie: user.cookie, body: { gpu: "NVIDIA GeForce RTX 4090" } })).status).toBe(400);
    await t.req("/v1/ssh-keys", { method: "POST", cookie: user.cookie, body: { name: "laptop", publicKey: SSH_ED25519 } });
  });

  it("creates a pod with the user's SSH key, SSH and Jupyter", async () => {
    const res = await t.req("/v1/instances", { method: "POST", cookie: user.cookie, body: { gpu: "NVIDIA GeForce RTX 4090" } });
    expect(res.status).toBe(201);
    const ins = await res.json();
    expect(ins.status).toBe("provisioning");
    const req = s.created[0];
    expect(req).toMatchObject({ gpu: { id: "NVIDIA GeForce RTX 4090", count: 1 }, startSsh: true, startJupyter: true, cloud: "SECURE", ports: ["22/tcp", "8888/http"] });
    expect(req.env.PUBLIC_KEY).toBe(SSH_ED25519);
  });

  it("charges nothing while provisioning, then meters per second once RUNNING", async () => {
    const t0 = new Date();
    await t.ctx.gpus.tick(t0);
    let bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("1.0000");
    s.pod = { ...s.pod, status: "RUNNING", ssh: { proxy: { command: "ssh abc@ssh.runpod.io" }, direct: null }, runtime: { gpus: [{ util: 80 }] } };
    await t.ctx.gpus.tick(t0);
    const row = (await t.db.query("SELECT * FROM instances")).rows[0];
    expect(row.status).toBe("running");
    // 120 seconds later
    await t.ctx.gpus.tick(new Date(new Date(row.last_metered_at).getTime() + 120_000));
    bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    // 0.69 USD/h x 1.6 = 1.104 credits/h -> 307 micro/s (rounded up) x 120 s = 0.036840
    expect(bal.credits).toBe("0.9631");
    const list = await (await t.req("/v1/instances", { cookie: user.cookie })).json();
    expect(list.instances[0].ssh.proxy).toBe("ssh abc@ssh.runpod.io");
    expect(list.instances[0].jupyter).toBe("https://pod-1-8888.proxy.runpod.net");
    const r = (await t.db.query("SELECT count(*) AS n FROM receipts WHERE kind='gpu_seconds'")).rows[0];
    expect(Number(r.n)).toBe(1);
  });

  it("stops the pod when the balance runs out", async () => {
    const row = (await t.db.query("SELECT * FROM instances")).rows[0];
    await t.ctx.gpus.tick(new Date(new Date(row.last_metered_at).getTime() + 10 * 3600_000));
    expect(s.actions).toContain("stop");
    const bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal.credits).toBe("0.0000");
    const st = (await t.db.query("SELECT status, stop_reason FROM instances")).rows[0];
    expect(st).toEqual({ status: "stopped", stop_reason: "balance_empty" });
  });

  it("stops idle pods after the idle window", async () => {
    await fund(t, user.uid, "5");
    const row = (await t.db.query("SELECT * FROM instances")).rows[0];
    await t.req(`/v1/instances/${row.id}/start`, { method: "POST", cookie: user.cookie });
    s.pod = { ...s.pod, status: "RUNNING", runtime: { gpus: [{ util: 0 }] } };
    const now = Date.now();
    await t.ctx.gpus.tick(new Date(now));
    await t.ctx.gpus.tick(new Date(now + 31 * 60_000));
    const st = (await t.db.query("SELECT status, stop_reason FROM instances")).rows[0];
    expect(st).toEqual({ status: "stopped", stop_reason: "idle" });
  });

  it("cancels queued pods instead of charging for waiting", async () => {
    s.queueNext = true;
    const r = await t.req("/v1/instances", { method: "POST", cookie: user.cookie, body: { gpu: "NVIDIA GeForce RTX 4090" } });
    expect(r.status).toBe(503);
    expect(s.actions).toContain("cancel-queued");
    s.queueNext = false;
  });

  it("says Runpod is not configured without an API key", async () => {
    const t2 = await setup();
    const r = await t2.req("/v1/gpus");
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("provider_not_configured");
  });
});
