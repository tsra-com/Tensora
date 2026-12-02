<p align="center">
  <img src="docs/banner.jpg" alt="Tensora — The onchain GPU cloud for people and agents" width="100%">
</p>

<h1 align="center">Tensora</h1>

<p align="center">
  <b>The onchain GPU cloud for people and AI agents.</b><br>
  Rent whole GPUs billed by the second, generate images / video / voice / 3D paid per output,<br>
  and let agents pay per request with x402. Built on Elysium, settled on Hyperliquid.
</p>

<p align="center">
  <img alt="Node" src="https://img.shields.io/badge/node-%3E%3D20-00c99a">
  <img alt="Tests" src="https://img.shields.io/badge/tests-66%20passing-2fd4ff">
  <img alt="Status" src="https://img.shields.io/badge/status-pre--launch-ffcf4a">
  <img alt="Token" src="https://img.shields.io/badge/%24TSRA-not%20launched-a6f04a">
</p>

---

## Contents

- [What is Tensora?](#what-is-tensora)
- [Features](#features)
- [Screenshots](#screenshots)
- [Repository layout](#repository-layout)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [How it works](#how-it-works)
- [API, MCP and x402](#api-mcp-and-x402)
- [Testing](#testing)
- [Deployment](#deployment)
- [Launch checklist](#launch-checklist)
- [Project status and roadmap](#project-status-and-roadmap)
- [Security](#security)
- [Brand assets](#brand-assets)
- [Panduan singkat (Bahasa Indonesia)](#panduan-singkat-bahasa-indonesia)
- [License](#license)

---

## What is Tensora?

Tensora is a GPU cloud you use with a crypto wallet instead of an email account. It has two products that share one
balance of **credits**:

| Product | What you get | How you pay |
|---|---|---|
| **Models** | Images, video, voice and 3D assets from ready-made AI models (via [fal.ai](https://fal.ai)) | A fixed price per output |
| **GPU rental** | A whole NVIDIA GPU (RTX 2000 Ada → B300) with SSH and Jupyter (via [Runpod](https://runpod.io)) | Per second while it runs |

**Credits:** 1 credit = $1 of listed prices. At launch a credit costs **0.70 USDC**, so everything is 30% off.
Users top up by sending USDC or HYPE on Elysium (a Hyperliquid L2); the server verifies the transfer onchain and adds credits. HYPE is priced with the Hyperliquid mid price minus a 2% haircut.

**Agents** get their own API keys with daily/total budgets and a kill switch, can connect over **MCP**, or pay each
request with **x402** (HTTP 402 Payment Required) without an account.

**$TSRA** is the planned token. Until its contract address is published, every token feature (pay with $TSRA, hourly
burns, Earn) is switched off and clearly labelled "launching soon".

---

## Features

**Website (23 pages)** — dark green animated theme, responsive down to 390 px.

- Landing page with animated GPU illustration, live demo tabs, bento cards, marquees
- Public pages: Catalog, Marketplace, Docs (20 sections), Blog + 6 articles, Roadmap, Changelog, Analytics, Receipts, Terms, Privacy, 404
- Dashboard: Overview, Billing, API & x402, Settings, My instances, SSH keys, Playground, 3D, Outputs, Serverless
- Wallet connect (MetaMask, Rabby, any injected wallet) with Sign-In With Ethereum
- Works in two modes: **live** (served by the backend, real data) and **demo** (opened as plain files, simulated data, clearly labelled)

**Backend (`server/`)**

- Sign-In With Ethereum (EIP-4361), httpOnly session cookie, API keys (hashed, shown once)
- Double-entry credits ledger in integer micro-credits; balances can never go negative; idempotent operations
- USDC and HYPE deposit verification onchain (viem), HYPE priced from Hyperliquid, refund requests with an admin payout queue
- Image uploads to fal storage for 3D (type checked by magic bytes, size-capped)
- Serverless endpoints on Runpod Serverless (Hugging Face model with the vLLM worker, or your own worker image), per-second job billing
- fal.ai outputs: reserve credits → generate → charge on success / release on failure
- Runpod GPU pods: create / start / stop / terminate, per-second metering, auto-stop on empty balance, budget cap or idle GPU, no charge if a pod never starts
- Agent budgets (daily cap, total cap, kill switch)
- x402 v2 "exact" scheme with facilitator verify/settle and replay protection
- MCP server over streamable HTTP (`/mcp`) and stdio
- Receipts for every charge, sealed hourly into OpenZeppelin-compatible Merkle roots with proofs
- Public stats endpoint powering the Analytics page
- Dockerfile, docker-compose, migrations, 66 automated tests

---

## Screenshots

| Landing | Dashboard |
|---|---|
| ![Landing](docs/screenshots/index.jpg) | ![Overview](docs/screenshots/overview.jpg) |
| **Marketplace** | **Playground** |
| ![Marketplace](docs/screenshots/marketplace.jpg) | ![Playground](docs/screenshots/playground.jpg) |
| **Docs** | **Analytics** |
| ![Docs](docs/screenshots/docs.jpg) | ![Analytics](docs/screenshots/analytics.jpg) |

<p align="center"><img src="docs/screenshots/mobile.jpg" alt="Mobile" width="260"></p>

---

## Repository layout

```
.
├── web/                    The website (23 pages), served by the backend
│   ├── index.html          Landing page
│   ├── *.html              22 other pages (catalog, marketplace, docs, overview, billing, …)
│   ├── assets/
│   │   ├── base.css        Theme, layout, landing-page styles (colours live in :root)
│   │   ├── pages.css       Shared components for all inner pages
│   │   ├── app.js          Nav, footer, wallet modal, chat, charts, API client, demo data, CONFIG
│   │   ├── live.js         Live views that replace demo data when the backend is reachable
│   │   ├── lattice.js      Animated tensor-lattice background
│   │   ├── blog-data.js    Blog articles
│   │   ├── og.jpg          Link preview image
│   │   └── favicon.svg
│   ├── sitemap.xml · robots.txt · changelog.xml
├── brand/                  Logo (SVG/PNG), avatar, X header, promo video
├── docs/                   Images used in this README
└── server/                 Backend (Node.js 20, Hono, PostgreSQL)
    ├── src/
    │   ├── app.js          HTTP app, routes, static site
    │   ├── config.js       Every environment variable with defaults
    │   ├── routes/         /v1 endpoints
    │   ├── services/       auth, ledger, deposits, outputs, gpus, x402, receipts, models …
    │   ├── providers/      fal.ai and Runpod clients
    │   ├── jobs.js         Background jobs (polling, metering, sealing receipts)
    │   ├── mcp.js          MCP server (HTTP) · mcp-stdio.js (stdio)
    │   └── migrate.js      SQL migrations runner
    ├── migrations/         SQL schema
    ├── test/               Vitest suites
    ├── API.md              Full endpoint reference
    ├── README.md           Backend deep-dive
    ├── .env.example        All settings, with sources for chain/provider values
    ├── Dockerfile
    └── docker-compose.yml  App + PostgreSQL 16
```

---

## Quick start

### 1. Just look at the website (no install)

Open `web/index.html` in a browser. The site runs in **demo mode**: everything works with simulated data stored in your browser.

### 2. Run the full site with the real backend

Requirements: **Node.js 20+** (and optionally Docker).

```bash
git clone https://github.com/<your-account>/tensora.git
cd tensora/server
npm install
cp .env.example .env
```

For local development, open `.env` and set:

```bash
NODE_ENV=development
DATABASE_URL=            # empty = embedded in-memory database (PGlite), nothing to install
SESSION_SECRET=any-long-random-string-at-least-32-characters
PUBLIC_URL=http://localhost:8787
```

Then start it:

```bash
npm run dev
```

Open **http://localhost:8787** (not the HTML file). The pages detect the backend and switch to **live mode**:
Connect wallet signs you in with your wallet, and balances, keys, instances and outputs come from the API.

Without `FAL_KEY` / `RUNPOD_API_KEY` the site still works and tells you clearly that the provider is not connected —
nothing is charged.

### 3. Or with Docker (app + PostgreSQL)

```bash
cd server
cp .env.example .env     # fill in SESSION_SECRET at least
docker compose up --build
```

---

## Configuration

All settings are environment variables. The full, commented list is in [`server/.env.example`](server/.env.example).

| Variable | Needed for | Description |
|---|---|---|
| `DATABASE_URL` | production | PostgreSQL connection string. Empty = in-memory PGlite (dev only) |
| `SESSION_SECRET` | always | 32+ random characters (`openssl rand -base64 48`) |
| `PUBLIC_URL` | always | Public https URL of the site (used as the sign-in domain) |
| `TREASURY_ADDRESS` | deposits | Wallet that receives USDC — **use a multisig such as Safe** |
| `CHAIN_ID` / `CHAIN_RPC_URL` / `USDC_ADDRESS` | deposits | Defaults to Elysium mainnet (chain 99901) and its USDC |
| `FAL_KEY` | outputs, uploads | fal.ai API key |
| `RUNPOD_API_KEY` | GPU rental, Serverless | Runpod API key |
| `HYPE_PRICE_HAIRCUT` | HYPE deposits | Fraction off the Hyperliquid mid (default 0.02) |
| `SERVERLESS_MARKUP` | Serverless | Credits/second = pool $/hour × markup / 3600 (default 2.2) |
| `X402_FACILITATOR_URL` / `X402_PAY_TO` / `X402_ASSET` | x402 | Facilitator and where agent payments go |
| `ADMIN_ADDRESSES` | refunds | Wallets allowed to process refund payouts |
| `CREDIT_PRICE_USDC` | pricing | USDC per credit (default 0.70) |
| `GPU_MARKUP` | pricing | Credits/hour = Runpod $/hour × markup (default 1.6) |
| `TOKEN_ADDRESS` | later | Set when $TSRA launches; empty keeps token features off |

**Frontend settings** (name, ticker, social links, demo data) are in the `CONFIG` object at the top of
[`web/assets/app.js`](web/assets/app.js). The landing page has its own `CONFIG` near the bottom of [`web/index.html`](web/index.html) — keep both in sync.
Colours are CSS variables in `:root` of [`web/assets/base.css`](web/assets/base.css).

### Getting provider keys

| Provider | Steps |
|---|---|
| **fal.ai** | Sign up at [fal.ai](https://fal.ai) → add billing → [Dashboard → Keys](https://fal.ai/dashboard/keys) → create key → `FAL_KEY` |
| **Runpod** | Sign up at [runpod.io](https://runpod.io) → add credit → Settings → API Keys → create key → `RUNPOD_API_KEY`. Set a spend limit in the console as a safety net |
| **x402** | Use or run a facilitator that supports your network. HyperEVM USDC supports EIP-3009; Elysium USDC needs a facilitator with `permit2` support |

Never paste keys into chats, issues or commits. Put them only in your host's secret settings or your local `.env`.

---

## How it works

```
 Browser (HTML/CSS/JS)                         Tensora server (Node.js + Hono)                 External
 ─────────────────────                         ───────────────────────────────                 ────────
 Connect wallet ── SIWE sign ───────────────►  /v1/auth  → session cookie
 Billing: send USDC ─ tx hash ──────────────►  /v1/deposits → verify Transfer onchain ───────► Elysium RPC
 Playground / 3D ───────────────────────────►  /v1/outputs → reserve credits → queue ────────► fal.ai
 Marketplace / Instances ───────────────────►  /v1/instances → create pod, meter per second ─► Runpod
 Agents (API key / MCP / x402) ─────────────►  /v1/*, /mcp, x402 402 → facilitator ──────────► x402 facilitator
                                                         │
                                                 PostgreSQL (ledger, users, pods, outputs, receipts)
                                                         │
                                                 Jobs: poll outputs · meter GPUs · seal receipts hourly
```

**Money model.** Amounts are integer micro-credits (1 credit = 1,000,000 units). Every movement is a balanced
double-entry transaction, and a database constraint stops any balance from going below zero. Outputs reserve credits
first and are only charged when the result is ready. GPUs are charged per second only while running.

**Pricing.** Model list prices are about 1.8× fal.ai's published cost and GPU credits per hour are Runpod's price × 1.6,
so revenue stays above cost after the 30% launch discount. Re-check provider prices regularly.

**Receipts.** Every charge produces a canonical JSON receipt whose hash becomes a Merkle leaf. Every hour the leaves are
sealed into a root; anyone can fetch a receipt with its proof and verify it. Posting roots onchain is planned for phase 2.

---

## API, MCP and x402

- **REST API:** base path `/v1`. Full reference with request/response examples: [`server/API.md`](server/API.md).
- **Auth for scripts and agents:** `Authorization: Bearer <api key>` (create keys on the *API & x402* page).
- **MCP:** streamable HTTP at `/mcp` (send your API key as a bearer token) or stdio with `npm run mcp:stdio`.
  Tools: `list_models`, `create_output`, `list_gpus`, `rent_gpu`, `stop_instance`, `get_balance`.
- **x402:** paid endpoints answer `402` with a `PAYMENT-REQUIRED` description; the agent signs a USDC authorization and
  retries with the payment header; the server verifies and settles through the configured facilitator.

Example:

```bash
curl -H "Authorization: Bearer $TENSORA_KEY" https://entertensora.com/v1/models
```

---

## Testing

```bash
cd server
npm test                                                        # 66 tests on embedded PGlite
TEST_DATABASE_URL=postgres://user@localhost:5432/postgres npm test   # same tests on a real PostgreSQL
npm run smoke                                                   # end-to-end check against a running server
```

Tests cover sign-in with a real wallet signature, ledger invariants, deposit verification, fal.ai and Runpod flows,
x402, receipts and MCP. Provider and blockchain calls use mocks shaped from the official API docs.
**Before launch, do one small paid run against the real fal.ai, Runpod and chain.**

---

## Deployment

Any Node.js host with managed PostgreSQL works. One process serves both the website and the API.

**Railway (recommended for a first deploy)**

1. Push this repository to GitHub.
2. In Railway: *New Project* → *Deploy from GitHub repo* → choose this repo.
3. Add a **PostgreSQL** service; Railway provides `DATABASE_URL`.
4. Set the service root directory to `server` (start command `npm start`), or deploy with `server/Dockerfile`.
5. Add the environment variables from [Configuration](#configuration): at least `NODE_ENV=production`,
   `SESSION_SECRET`, `PUBLIC_URL`, `TREASURY_ADDRESS`, plus provider keys when ready.
6. Add your domain under *Settings → Domains*, then set `PUBLIC_URL` to it.
7. Check `https://entertensora.com/healthz` returns OK.

**Render:** Web Service (Node, root `server`, build `npm ci`, start `npm start`) + Render PostgreSQL.
**Fly.io:** `fly launch` with the Dockerfile, `fly postgres create`, `fly postgres attach`, `fly secrets set …`.

Migrations run automatically on start. Health check: `GET /healthz`.

---

## Launch checklist

- [ ] Domain bought and pointed to the host; `PUBLIC_URL` uses https
- [ ] Managed PostgreSQL with automatic backups
- [ ] `SESSION_SECRET` generated and stored only in the host's secrets
- [ ] Treasury is a **multisig** (e.g. Safe) and `TREASURY_ADDRESS` is set
- [ ] `FAL_KEY` and `RUNPOD_API_KEY` set; spend limits configured in both provider dashboards
- [ ] One small real deposit, one real output and one short GPU rental tested end to end
- [ ] `ADMIN_ADDRESSES` set and a refund tested
- [ ] Low `MAX_DEPOSIT_USDC` for the first weeks
- [ ] Terms and Privacy reviewed by a lawyer; `[Company Name]` / `[Jurisdiction]` placeholders filled
- [ ] Social links (X, GitHub) filled in `CONFIG`
- [ ] Independent security review of the backend (and of contracts in phase 2)
- [ ] When $TSRA launches: set `TOKEN_ADDRESS`, update the contract address shown on the site

---

## Project status and roadmap

| Area | Status |
|---|---|
| Website (23 pages, live + demo modes, truthful copy) | ✅ Done |
| Wallet sign-in, credits ledger, USDC and HYPE deposits, refunds queue | ✅ Done, tested |
| fal.ai outputs, 3D from uploaded images | ✅ Done, tested against mocks — needs `FAL_KEY` |
| Runpod GPU rental with metering, Serverless endpoints | ✅ Done, tested against mocks — needs `RUNPOD_API_KEY` |
| API keys, agent budgets, MCP, x402 | ✅ Done, tested — x402 needs a facilitator |
| Hourly Merkle receipts, public stats | ✅ Done (roots published by the API) |
| Receipt roots posted onchain | ⏳ Next |
| kHYPE and UBTC payments | ⏳ Next |
| Automatic GPU routing from the saved preference | ⏳ Next |
| Image-to-video from uploads | ⏳ Next |
| $TSRA token: pay with token, burns, Earn | ⏳ After the contract address is published |
| P-Image, Pruna Video, Seedance 2.5 models | ⏸ Disabled until a fal.ai model id is mapped |

---

## Security

- Secrets live only in environment variables. `.env` is git-ignored — never commit it.
- The server never holds a key that can move funds. Deposits go to your treasury; refunds and burns are sent by an admin from their own wallet. The only key it may hold is the optional receipt-root poster (`RECEIPTS_POSTER_KEY`), a dedicated wallet with a little HYPE for gas that can only post roots.
- Rate limiting is in-process; add edge limits (e.g. Cloudflare) when running several instances.
- Get an independent audit before handling significant funds, and before deploying any smart contract.
- Selling compute for crypto and launching a token have legal and tax obligations in most countries — get advice.

Found a vulnerability? Please report it privately to the maintainers instead of opening a public issue.

---

## Brand assets

| File | Use |
|---|---|
| `brand/tensora-logo.svg` | Logo, vector (any size) |
| `brand/tensora-logo-512.png` | Logo, transparent PNG — token listings, DEXs |
| `brand/tensora-avatar-400.png` | Profile picture for X |
| `brand/tensora-x-header-1500x500.png` | X header (also 3000×1000 for retina) |

Palette: mint `#00c99a` · cyan `#2fd4ff` · lime `#a6f04a` · amber `#ffcf4a` on black-green `#000307 → #008a6c`.
Fonts: [Geist and Geist Mono](https://vercel.com/font).

---

## Panduan singkat (Bahasa Indonesia)

**Tensora** adalah cloud GPU onchain: sewa GPU per detik dan buat gambar/video/suara/3D per output, dibayar dengan
credits yang dibeli memakai USDC di jaringan Elysium (Hyperliquid). Agent AI bisa membayar lewat API key, MCP, atau x402.

**Melihat website saja:** buka `web/index.html` di browser (mode demo, data simulasi).

**Menjalankan website + backend asli:**

```bash
cd server
npm install
cp .env.example .env    # isi NODE_ENV=development, SESSION_SECRET, PUBLIC_URL=http://localhost:8787, kosongkan DATABASE_URL
npm run dev             # buka http://localhost:8787
```

**Yang perlu disiapkan sebelum peluncuran:**

1. Akun dan API key **fal.ai** (`FAL_KEY`) dan **Runpod** (`RUNPOD_API_KEY`) — simpan hanya di pengaturan rahasia hosting.
2. Wallet treasury **multisig** (misalnya Safe) untuk menerima USDC → `TREASURY_ADDRESS`.
3. Hosting (Railway/Render/Fly) + PostgreSQL + domain → `DATABASE_URL`, `PUBLIC_URL`, `SESSION_SECRET`.
4. Uji coba berbayar kecil (deposit, output, sewa GPU) sebelum diumumkan.
5. Terms & Privacy dicek pengacara; audit keamanan sebelum dana besar masuk.
6. Setelah token $TSRA rilis: isi `TOKEN_ADDRESS` dan contract address di `CONFIG`.

**Tempat mengedit:** nama/ticker/link di `web/assets/app.js` (`CONFIG`) dan `web/index.html`; warna di `web/assets/base.css`;
artikel blog di `web/assets/blog-data.js`; harga dan pengaturan server di `server/.env`.

---

## License

No license has been chosen yet, so all rights are reserved by default. Add a `LICENSE` file before accepting outside
contributions or making the repository public.
