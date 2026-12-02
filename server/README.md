# Tensora server

Backend for the Tensora website: wallet sign-in, a credits ledger, USDC deposits, AI outputs through **fal.ai**,
GPU rental through **Runpod**, agent budgets, **x402** pay-per-request, an **MCP** server, and hourly
Merkle-sealed receipts. Node.js 20+ (ESM JavaScript), Hono, PostgreSQL.

Endpoint reference for the frontend: [API.md](./API.md).

## Architecture

```
website (../web/*.html) ──fetch /v1──►  Hono app (src/app.js)
                                        │
          ┌──────────── services ───────┼───────────────────────────────────┐
          │ auth (SIWE, JWT cookie, API keys)   ledger (double-entry credits) │
          │ deposits (USDC verify via viem)     outputs (fal.ai queue)        │
          │ gpus (Runpod pods, metering)        x402 (facilitator verify/settle)
          │ receipts (sha256 leaves → OpenZeppelin Merkle roots, hourly)      │
          └──────────────────────────────┬───────────────────────────────────┘
                                         ▼
                                    PostgreSQL  ◄── jobs (src/jobs.js, advisory-locked)
```

- **Money model.** 1 credit = $1 of listed prices; credits sell for `CREDIT_PRICE_USDC` (0.70) — that is the 30% launch discount.
  Amounts are integer micro-credits. Every movement is a balanced double-entry transaction; user balances can never go negative
  (database CHECK). Outputs **reserve** credits and are charged only on success; GPUs are charged per second only while RUNNING.
- **Pricing.** Model list prices (src/services/models.js) are ~1.8× fal.ai's published cost so revenue (list × 0.70) stays above cost.
  GPU credits/hour = Runpod USD/hour × `GPU_MARKUP` (default 1.6 → you earn 1.12× cost). Re-check provider prices regularly.
- **Jobs.** Poll fal outputs every 5 s, meter/sync GPUs every 60 s, seal receipts every 5 min. Each job holds a Postgres advisory
  lock, so you can run several app instances.
- **Token.** $TSRA is live on Elysium (`0x40B64599c11e749c5Cef575e27267f1570b57Ffd`). With `TOKEN_ADDRESS` set: pay for credits
  with $TSRA (priced from its onchain pool, min of spot and a 30-minute average, minus 5%, refused when the pool is thin), hourly
  burn batches for the $TSRA behind spent credits (an admin sends them from the treasury; the server verifies the transaction), and
  holder perks from `PERK_TIERS`. A price sample job runs every minute and the burn job every hour.

## Run locally

```bash
cd server
npm install
cp .env.example .env      # leave DATABASE_URL empty to use embedded PGlite (in-memory)
npm run dev               # http://localhost:8787  (serves the website too)
npm test                  # 66 tests on PGlite
TEST_DATABASE_URL=postgres://user@localhost:5432/postgres npm test   # same tests on a real PostgreSQL
npm run smoke             # against a running server (BASE_URL=...)
```
With Docker: `docker compose up --build` (app + Postgres 16).

## Run the full site locally

The server serves the website from `../web/`, so one process gives you the site and the API on the same origin.

1. `cd server && npm install && cp .env.example .env` (leave `DATABASE_URL` empty for in-memory PGlite).
2. `npm run dev`, then open **http://localhost:8787** (not the HTML file directly).
3. Pages detect the backend through `/healthz` and switch to **live mode**: Connect wallet signs in with SIWE
   (`/v1/auth/nonce?address=` returns a ready-to-sign message), balances, API keys, SSH keys, settings, outputs,
   instances, deposits, refunds, stats, and receipts all come from the API. `web/assets/live.js` holds the live views.
4. Without provider keys the pages say so: the catalog still lists models with live prices, the playground refuses
   with "provider not connected" (nothing is charged), and the marketplace shows "GPU rental is launching soon".
5. Opened as a file or on a static host with no backend, the site stays in **demo mode** with simulated data.

To try a real deposit locally, set `USDC_ADDRESS`, `TREASURY_ADDRESS` and `CHAIN_RPC_URL` (or point them at a testnet).
`PUBLIC_CHAIN_RPC_URL` is the RPC given to browsers for "add network"; it must never contain an API key.

## Environment variables

See `.env.example` for every variable with comments and sources. The important ones:

| Variable | Required | What it does |
|---|---|---|
| `DATABASE_URL` | prod | PostgreSQL URL. Empty = PGlite (dev only, not persistent) |
| `SESSION_SECRET` | prod | ≥32 random chars; signs session cookies |
| `PUBLIC_URL` | prod | Public https URL; becomes the SIWE domain and webhook base |
| `TREASURY_ADDRESS` | for deposits | Wallet that receives USDC (use a multisig) |
| `CHAIN_ID`, `CHAIN_RPC_URL`, `USDC_ADDRESS` | for deposits | Defaults: Elysium mainnet 99901 + its USDC (verified) |
| `FAL_KEY` | for outputs | fal.ai API key |
| `RUNPOD_API_KEY` | for GPUs | Runpod API key |
| `X402_FACILITATOR_URL`, `X402_PAY_TO`, `X402_ASSET` | for x402 | Facilitator and where agent payments go |
| `TOKEN_ADDRESS` | for $TSRA | The $TSRA contract |
| `TSRA_PRICE_POOL`, `TSRA_PRICE_KIND`, `TSRA_PRICE_QUOTE` | for paying with $TSRA | Pool the price is read from. Empty = token payments off |
| `PERK_TIERS` | for perks | JSON tiers by $TSRA held. Empty = no perks |
| `ADMIN_ADDRESSES` | ops | Wallets that can process refund payouts and confirm $TSRA burns |
| `GPU_MARKUP`, `CREDIT_PRICE_USDC` | pricing | See money model |

Missing provider keys never fake success: the matching endpoints return `503 provider_not_configured`.

## Getting provider keys

- **fal.ai:** sign up at https://fal.ai, add billing, create a key at https://fal.ai/dashboard/keys → `FAL_KEY`.
  Verified model ids are in `src/services/models.js`; P-Image, Pruna Video and Seedance 2.5 are disabled until you map them
  (`UPDATE models SET provider_model='…', enabled=true WHERE id='…'`).
- **Runpod:** sign up at https://runpod.io, add credit, create an API key (Settings → API Keys) → `RUNPOD_API_KEY`.
  Pods use the user's own SSH public keys and start Jupyter on port 8888 (`https://<pod>-8888.proxy.runpod.net`).
  Set a spend limit in the Runpod console as a safety net.
- **x402 facilitator:** run or choose a facilitator that supports your network. On HyperEVM (`eip155:999`) USDC supports
  EIP-3009. Elysium USDC does not expose EIP-3009, so x402 on Elysium needs a facilitator with `permit2` support.

## Deploy

Any Node host + managed Postgres works. Always set `NODE_ENV=production`, `SESSION_SECRET`, `PUBLIC_URL` (https) and `DATABASE_URL`.

- **Railway:** new project → add PostgreSQL → deploy this repo with root `server/` (start `npm start`) or the Dockerfile
  (`docker build -f server/Dockerfile .` from the repository root). Set variables; `DATABASE_URL` comes from the Postgres plugin.
- **Render:** Web Service (Node, root `server`, build `npm ci`, start `npm start`) + Render PostgreSQL; add env vars.
- **Fly.io:** `fly launch` with the Dockerfile, `fly postgres create` + `fly postgres attach`, `fly secrets set ...`.

Migrations run automatically on start (`npm run migrate` to run them alone). Health check: `GET /healthz`.
When building the Docker image from the repository root, keep the `.dockerignore` there with `server/node_modules` and `server/.env`.

## Security notes (read before going live)

- **Secrets** live only in environment variables / your host's secret store. Never commit `.env`. Rotate any key you paste anywhere.
- **Treasury:** use a multisig (e.g. Safe). The server never holds private keys; refunds are paid manually by an admin.
- **Audit before mainnet money.** Have the backend and, in phase 2, every smart contract reviewed by an independent auditor.
  Start with low `MAX_DEPOSIT_USDC` and provider spend limits.
- **Rate limiting** is in-process; behind several instances or a CDN, add limits at the edge too.
- **Legal:** selling compute for crypto and launching a token have legal and tax obligations in most countries — get advice.
- Outputs are generated by third-party models; review fal.ai's and Runpod's acceptable-use terms and add content moderation if needed.

## Status

Works and is tested (81 tests, PGlite and real Postgres 16): SIWE auth, sessions, API keys with budgets and kill switch,
ledger invariants, USDC and HYPE deposit verification (HYPE priced from Hyperliquid allMids with a haircut), refund queue,
fal.ai outputs (reserve/settle/refund), image uploads to fal storage, Runpod pods (create/start/stop/terminate, metering,
empty-balance/budget/idle stop, start timeout, queued-pod cancel), Runpod Serverless endpoints (create/delete, run/runsync,
status polling, per-job billing with receipts, budgets), x402 v2 (402 shape, verify/settle, replay protection), receipts
with Merkle proofs, MCP over HTTP and stdio, `/v1/config`, $TSRA payments (pool pricing, TWAP and liquidity guards), FIFO burn
batches with onchain burn verification, and holder perks (tiers, capped discounts, free daily images).
The website pages are wired to this API (`web/assets/live.js`) and fall back to demo mode when the API is unreachable.

Not done yet: Earn (not planned), posting receipt roots onchain (`RECEIPTS_CONTRACT`),
kHYPE/UBTC payments, automatic GPU routing, image-to-video from uploads.
Provider calls were tested against mocks shaped from the official docs; do one real run with small amounts after adding keys.
