// Runtime configuration, read once from environment variables.
// Every variable is documented in server/README.md and server/.env.example.
import { z } from "zod";

const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === "boolean" ? v : ["1", "true", "yes", "on"].includes(v.toLowerCase())));
const num = (d) => z.coerce.number().default(d);
const str = (d = "") => z.string().default(d);
const addr = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x address")
  .or(z.literal(""))
  .default("");

const schema = z.object({
  NODE_ENV: str("development"),
  PORT: num(8787),
  PUBLIC_URL: str("http://localhost:8787"), // where this server is reachable (used for webhooks, SIWE domain)
  STATIC_DIR: str(""), // defaults to ../web (the website next to server/)
  CORS_ORIGINS: str(""), // comma separated; empty = same-origin only

  BRAND_NAME: str("Tensora"),
  TOKEN_SYMBOL: str("TSRA"),
  TOKEN_ADDRESS: addr, // empty until the token launches -> all token features disabled

  DATABASE_URL: str(""), // postgres://... ; empty or "pglite:" => embedded PGlite (dev/tests only)
  SESSION_SECRET: str(""),
  SESSION_TTL_HOURS: num(24 * 7),
  ADMIN_ADDRESSES: str(""), // comma separated wallet addresses allowed to use /v1/admin

  // Chain used for deposits (default: Elysium mainnet, see .env.example for sources)
  CHAIN_ID: num(99901),
  CHAIN_NAME: str("Elysium"),
  CHAIN_RPC_URL: str("https://rpc.elysium.kinetiq.xyz"),
  CHAIN_EXPLORER_URL: str("https://elysium.kinetiq.xyz/explorer"),
  // RPC URL handed to browsers for wallet_addEthereumChain. Must be a PUBLIC endpoint (never one with an API key).
  PUBLIC_CHAIN_RPC_URL: str("https://rpc.elysium.kinetiq.xyz"),
  USDC_ADDRESS: addr,
  USDC_DECIMALS: num(6),
  TREASURY_ADDRESS: addr,
  MIN_CONFIRMATIONS: num(3),
  MIN_DEPOSIT_USDC: num(5),
  MAX_DEPOSIT_USDC: num(10000),

  // Credits
  CREDIT_PRICE_USDC: num(0.7), // 1 credit = $1 of listed prices, sold for this many USDC

  // fal.ai
  FAL_KEY: str(""),
  FAL_QUEUE_URL: str("https://queue.fal.run"),
  FAL_WEBHOOK_SECRET: str(""), // random string appended to the webhook URL path

  // Runpod
  RUNPOD_API_KEY: str(""),
  RUNPOD_API_URL: str("https://api.runpod.io"),
  RUNPOD_CLOUD: z.enum(["SECURE", "COMMUNITY"]).default("SECURE"),
  RUNPOD_DEFAULT_IMAGE: str("runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04"),
  RUNPOD_CONTAINER_DISK_GB: num(40),
  // Credits charged per GPU hour = Runpod USD cost x GPU_MARKUP. Users buy credits at CREDIT_PRICE_USDC,
  // so revenue per hour = cost x markup x 0.70. Keep GPU_MARKUP above 1/CREDIT_PRICE_USDC (1.43) to stay profitable.
  GPU_MARKUP: num(1.6),
  POD_START_TIMEOUT_MIN: num(10),
  POD_IDLE_UTIL_PCT: num(3),
  POD_IDLE_STOP_MIN: num(30),
  POD_MIN_PREPAID_MIN: num(10), // balance must cover this many minutes to start a pod
  STOPPED_POD_TERMINATE_MIN: num(60),

  // x402 (pay-per-request for agents). Disabled unless facilitator + payTo are set.
  X402_FACILITATOR_URL: str(""),
  X402_FACILITATOR_AUTH: str(""), // optional "Bearer ..." header for the facilitator
  X402_NETWORK: str("eip155:999"), // CAIP-2. HyperEVM mainnet = 999
  X402_ASSET: addr, // USDC on that network
  X402_ASSET_NAME: str("USDC"), // EIP-712 domain name of the asset
  X402_ASSET_VERSION: str("2"), // EIP-712 domain version of the asset
  X402_TRANSFER_METHOD: z.enum(["eip3009", "permit2"]).default("eip3009"),
  X402_PAY_TO: addr,
  X402_MAX_TIMEOUT_SECONDS: num(120),

  // HYPE deposits (native gas token on Elysium: https://elysium.kinetiq.xyz/docs/connecting-to-elysium).
  // Priced with Hyperliquid's public info API allMids
  // (https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint), minus a haircut.
  HYPE_DEPOSITS_ENABLED: bool.default(true),
  HYPERLIQUID_INFO_URL: str("https://api.hyperliquid.xyz/info"),
  HYPE_PRICE_KEY: str("HYPE"),
  HYPE_PRICE_HAIRCUT: num(0.02),

  // User uploads (images for 3D / image-to-video) go to fal storage. Same FAL_KEY.
  FAL_REST_URL: str("https://rest.fal.ai"),
  UPLOAD_MAX_MB: num(10),

  // Runpod Serverless (same RUNPOD_API_KEY). Jobs run on https://api.runpod.ai/v2/{endpoint}/...
  RUNPOD_SERVERLESS_URL: str("https://api.runpod.ai"),
  RUNPOD_VLLM_IMAGE: str("runpod/worker-v1-vllm:v2.32.1"),
  // Charged per execution second = pool $/hr x SERVERLESS_MARKUP / 3600. Runpod also bills idle and cold-start
  // seconds that a job does not report, so keep this well above GPU_MARKUP.
  SERVERLESS_MARKUP: num(2.2),
  SERVERLESS_MAX_WORKERS: num(3),
  SERVERLESS_MAX_ENDPOINTS_PER_USER: num(3),
  SERVERLESS_MIN_BALANCE_SECONDS: num(60), // balance must cover this many seconds to submit a job

  RECEIPTS_CONTRACT: addr, // phase 2: onchain registry for hourly roots
  RATE_LIMIT_PER_MIN: num(120),
  JOBS_ENABLED: bool.default(true),
  LOG_LEVEL: str("info"),
});

export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid configuration: ${msg}`);
  }
  const c = parsed.data;
  if (!c.SESSION_SECRET) {
    if (c.NODE_ENV === "production") throw new Error("SESSION_SECRET is required in production");
    c.SESSION_SECRET = "dev-only-insecure-secret-change-me-0123456789";
  }
  if (c.SESSION_SECRET.length < 32 && c.NODE_ENV === "production") throw new Error("SESSION_SECRET must be at least 32 characters");
  // PGlite keeps data in memory only: in production every restart would wipe balances and users.
  if (c.NODE_ENV === "production" && (!c.DATABASE_URL || c.DATABASE_URL.startsWith("pglite")) && env.ALLOW_EPHEMERAL_DB !== "true")
    throw new Error("DATABASE_URL is required in production (set ALLOW_EPHEMERAL_DB=true only for throwaway demos)");
  // Elysium mainnet USDC (https://elysium.kinetiq.xyz/docs/contract-addresses). Used only when no address is set
  // and the chain is Elysium mainnet, so the operator only has to provide TREASURY_ADDRESS.
  if (!c.USDC_ADDRESS && c.CHAIN_ID === 99901) c.USDC_ADDRESS = "0xb47c4C8F73F009CC0C0d3f92B388d13E293F0B65";
  c.admins = c.ADMIN_ADDRESSES.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  c.corsOrigins = c.CORS_ORIGINS.split(",").map((s) => s.trim()).filter(Boolean);
  c.tokenLaunched = Boolean(c.TOKEN_ADDRESS);
  c.x402Enabled = Boolean(c.X402_FACILITATOR_URL && c.X402_PAY_TO && c.X402_ASSET);
  c.depositsEnabled = Boolean(c.CHAIN_RPC_URL && c.USDC_ADDRESS && c.TREASURY_ADDRESS);
  c.hypeDepositsEnabled = Boolean(c.HYPE_DEPOSITS_ENABLED && c.CHAIN_RPC_URL && c.TREASURY_ADDRESS);
  return c;
}
