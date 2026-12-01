import { describe, it, expect, beforeAll } from "vitest";
import { setup, login, fund, fakeFetch } from "./helpers.js";

const Q = "https://queue.fal.run";
function falMock(state) {
  return fakeFetch(
    [
      ["POST", /queue\.fal\.run\/fal-ai\/flux\/schnell/, (_u, body) => {
        state.submitted.push(body);
        const id = `req-${state.submitted.length}`;
        return { body: { status: "IN_QUEUE", request_id: id, status_url: `${Q}/fal-ai/flux/requests/${id}/status`, response_url: `${Q}/fal-ai/flux/requests/${id}`, cancel_url: `${Q}/fal-ai/flux/requests/${id}/cancel` } };
      }],
      ["GET", /\/requests\/req-\d+\/status$/, (u) => ({ body: { status: state.status[u.match(/req-\d+/)[0]] || "IN_PROGRESS" } })],
      ["GET", /\/requests\/req-\d+$/, (u) => state.result[u.match(/req-\d+/)[0]]],
    ],
    state.calls,
  );
}

describe("outputs via fal.ai queue", () => {
  let t, user, state;
  beforeAll(async () => {
    state = { submitted: [], status: {}, result: {}, calls: [] };
    t = await setup({ env: { FAL_KEY: "test-fal-key" }, fetch: falMock(state) });
    user = await login(t);
    await fund(t, user.uid, "1");
  });

  it("lists the catalog with unverified models disabled", async () => {
    const { models } = await (await t.req("/v1/models")).json();
    expect(models.find((m) => m.id === "flux-schnell").enabled).toBe(true);
    expect(models.find((m) => m.id === "p-image").enabled).toBe(false);
  });

  it("reserves credits, submits with the fal Key header, and settles on success", async () => {
    const res = await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "flux-schnell", prompt: "a mint wave", num_images: 2 } });
    expect(res.status).toBe(202);
    const o = await res.json();
    expect(o.status).toBe("running");
    expect(o.credits).toBe("0.0120");
    const submit = state.calls.find((c) => c.method === "POST");
    expect(submit.headers.Authorization).toBe("Key test-fal-key");
    expect(state.submitted[0]).toEqual({ prompt: "a mint wave", num_images: 2 });
    let bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal).toEqual({ credits: "0.9880", reserved: "0.0120" });

    state.status["req-1"] = "COMPLETED";
    state.result["req-1"] = { body: { images: [{ url: "https://fal.media/a.jpg" }, { url: "https://fal.media/b.jpg" }], seed: 1 } };
    await t.ctx.outputs.pollOpen();
    const done = await (await t.req(`/v1/outputs/${o.id}`, { cookie: user.cookie })).json();
    expect(done.status).toBe("completed");
    expect(done.urls).toEqual(["https://fal.media/a.jpg", "https://fal.media/b.jpg"]);
    expect(done.receipt).toMatch(/^rcp_/);
    bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal).toEqual({ credits: "0.9880", reserved: "0.0000" });
  });

  it("refunds the hold when the model fails", async () => {
    const o = await (await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "flux-schnell", prompt: "x" } })).json();
    state.status["req-2"] = "COMPLETED";
    state.result["req-2"] = { status: 422, body: { detail: "nsfw" } };
    await t.ctx.outputs.pollOpen();
    const done = await (await t.req(`/v1/outputs/${o.id}`, { cookie: user.cookie })).json();
    expect(done.status).toBe("failed");
    const bal = await (await t.req("/v1/balance", { cookie: user.cookie })).json();
    expect(bal).toEqual({ credits: "0.9880", reserved: "0.0000" });
  });

  it("returns 402 when credits are short and 400 for disabled models", async () => {
    expect((await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "vidu-q3", prompt: "x" } })).status).toBe(402);
    expect((await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "p-image", prompt: "x" } })).status).toBe(400);
    expect((await t.req("/v1/outputs", { method: "POST", cookie: user.cookie, body: { model: "flux-schnell", prompt: "x", image_size: "1920x1080" } })).status).toBe(400);
  });

  it("says the provider is not configured when FAL_KEY is missing", async () => {
    const t2 = await setup();
    const u2 = await login(t2);
    await fund(t2, u2.uid, "1");
    const r = await t2.req("/v1/outputs", { method: "POST", cookie: u2.cookie, body: { model: "flux-schnell", prompt: "x" } });
    expect(r.status).toBe(503);
    expect((await r.json()).error.code).toBe("provider_not_configured");
  });
});
