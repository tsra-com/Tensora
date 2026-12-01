// MCP over stdio, for agents that launch the server as a local process.
// Usage: TENSORA_API_KEY=tsra_live_... DATABASE_URL=... node src/mcp-stdio.js
// (Remote agents should use the HTTP endpoint instead: POST https://<host>/mcp with the API key as Bearer.)
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createContext } from "./context.js";
import { buildMcpServer } from "./mcp.js";

const ctx = await createContext({ log: (m) => process.stderr.write(m + "\n") });
const key = process.env.TENSORA_API_KEY;
const who = key ? await ctx.auth.readKey(key) : null;
if (!who) {
  process.stderr.write("Set TENSORA_API_KEY to a valid API key.\n");
  process.exit(1);
}
const server = buildMcpServer(ctx, { uid: who.uid, apiKeyId: who.apiKeyId });
await server.connect(new StdioServerTransport());
