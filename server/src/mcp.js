// MCP server (official @modelcontextprotocol/sdk). Exposed over streamable HTTP at /mcp and over stdio.
// Every tool call runs as the user who owns the API key, with that key's agent budget.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { fmtCredits } from "./lib/util.js";
import * as L from "./services/ledger.js";
import { toPublicModel } from "./services/models.js";

/** @param {{ uid: string, apiKeyId: string }} who */
export function buildMcpServer(ctx, who) {
  const { db, cfg, outputs, gpus } = ctx;
  const server = new McpServer({ name: `${cfg.BRAND_NAME.toLowerCase()}`, version: "0.1.0" });
  const ok = (data) => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }] });
  const fail = (e) => ({ isError: true, content: [{ type: "text", text: `${e.code || "error"}: ${e.message}` }] });
  const wrap = (fn) => async (args) => {
    try {
      return ok(await fn(args || {}));
    } catch (e) {
      return fail(e);
    }
  };

  server.registerTool("get_balance", { description: `Credits available to this agent on ${cfg.BRAND_NAME}.` }, wrap(async () => ({
    credits: fmtCredits(await L.balanceOf(db, L.acct.user(who.uid))),
  })));

  server.registerTool("list_models", { description: "List media models (image, video, voice, 3D) with their price in credits per unit." }, wrap(async () => {
    const { rows } = await db.query("SELECT * FROM models WHERE enabled ORDER BY type, list_price");
    return rows.map((m) => toPublicModel(m, cfg.CREDIT_PRICE_USDC));
  }));

  server.registerTool(
    "create_output",
    {
      description: "Generate an image, video, voice file, or 3D asset. Returns an output id; poll get_output until status is completed.",
      inputSchema: {
        model: z.string().describe("Model id from list_models, e.g. flux-schnell"),
        prompt: z.string().max(2000).optional(),
        text: z.string().max(5000).optional(),
        image_url: z.string().url().optional(),
        image_size: z.string().optional(),
        duration: z.number().int().min(5).max(15).optional(),
        num_images: z.number().int().min(1).max(4).optional(),
      },
    },
    wrap(({ model, ...params }) => outputs.create({ uid: who.uid, apiKeyId: who.apiKeyId, modelId: model, params })),
  );

  server.registerTool("get_output", { description: "Get an output's status and result URLs.", inputSchema: { id: z.string() } }, wrap(({ id }) => outputs.get(who.uid, id)));

  server.registerTool("list_gpus", { description: "List rentable GPU types with live availability and credits per hour." }, wrap(() => gpus.catalog()));

  server.registerTool(
    "rent_gpu",
    {
      description: "Rent a GPU with SSH and Jupyter, billed per second from credits. Requires an SSH key on the account.",
      inputSchema: { gpu: z.string().describe("GPU type id from list_gpus"), count: z.number().int().min(1).max(8).optional() },
    },
    wrap(({ gpu, count }) => gpus.rent({ uid: who.uid, apiKeyId: who.apiKeyId, gpuId: gpu, count: count || 1 })),
  );

  server.registerTool("list_instances", { description: "List this account's GPU instances." }, wrap(() => gpus.list(who.uid)));

  server.registerTool("stop_instance", { description: "Stop a running GPU instance. Billing stops immediately.", inputSchema: { id: z.string() } }, wrap(({ id }) => gpus.stop(who.uid, id, "agent")));

  return server;
}
