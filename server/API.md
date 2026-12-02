# Tensora API reference (v1)

Base URL: same origin as the website (the server serves both), e.g. `https://entertensora.com`.
All bodies are JSON. Credits are returned as strings with 4 decimals, truncated (never rounded up).

**Auth.** Browser: sign in with SIWE (below). The server sets an httpOnly cookie `tensora_session`; send requests with `credentials: "include"`.
Agents/scripts: `Authorization: Bearer tsra_live_...` (create keys while signed in).
Endpoints marked *session* refuse API keys.

**Errors.** `{ "error": { "code", "message", "details"? }, "requestId" }` with HTTP status. Common codes:
`bad_request` 400, `unauthorized` 401, `insufficient_credits` 402, `forbidden` 403, `not_found` 404, `conflict` 409,
`token_not_launched` 409, `rate_limited` 429, `provider_error` 502, `provider_not_configured` 503, `no_capacity` 503.
Every response carries `X-Request-Id`; include it when reporting a problem.

## Public

| Method | Path | Notes |
|---|---|---|
| GET | `/healthz` | `{ ok, db }` |
| GET | `/v1/config` | brand, token status, chain (`id, name, explorer, rpcUrl, usdc, usdcDecimals, treasury`), credit price, which providers are configured, x402 info |
| GET | `/v1/models` | `{ models: [{ id, name, type, unit, credits, usdc, enabled, note? }] }` — `credits` = price per unit |
| GET | `/v1/gpus` | live Runpod catalog: `{ gpus: [{ id, name, vram, availability, creditsPerHour, usdcPerHour, creditsPerSecond }] }` |
| GET | `/v1/stats` | analytics from real data: GPU hours, outputs by type, wallets, deposits, latest receipt roots |
| GET | `/v1/token` | symbol, address, decimals, `payments` (`live` / `price_source_not_configured`), price source, burn totals, perk tiers. 409 `token_not_launched` until `TOKEN_ADDRESS` is set |
| GET | `/v1/token/price` | the price a $TSRA deposit would get now: `{ ok: true, priceUsd, spotUsd, twapUsd, samples, liquidityUsd, haircut, ... }` or `{ ok: false, code, message }` |
| GET | `/v1/token/burns` | `{ pending, burned, burnAddress, onchainFromTreasury, burns: [{ txHash, amount, at, explorer }] }` |
| GET | `/v1/deposits/info` | chain id, USDC address, treasury, credit price, min/max |
| GET | `/v1/receipts/:id` | `{ body, leaf, root, proof, sealed }` |
| POST | `/v1/receipts/verify` | `{ id }` or `{ body, proof, root }` → `{ valid, reason?, leaf }` |
| POST | `/v1/outputs/quote` | same body as create → `{ units, credits }` |

## Sign in (SIWE, EIP-4361)

1. `GET /v1/auth/nonce` → `{ nonce, domain, uri, chainId, statement }`. With `?address=0x…` it also returns `message`: a ready-to-sign EIP-4361 message (checksummed address), so browsers can skip step 2.
2. Build the message with those fields (e.g. viem `createSiweMessage({ address, chainId, domain, nonce, uri, version: "1", statement })`) and sign it with `personal_sign`.
3. `POST /v1/auth/verify` `{ message, signature }` → sets the cookie, returns `{ user: { id, address } }`.
4. `POST /v1/auth/logout`.

Nonces expire after 10 minutes and work once. Smart-contract wallets are verified through the chain RPC.

## Account

| Method | Path | Body / notes |
|---|---|---|
| GET | `/v1/me` | `{ id, address, credits, reserved, settings, admin, via, tsraBalance, tier, perks }`. `perks`: `{ enabled, balance, tier, discountPct, freeImagesPerDay, freeImagesLeft }` (balance cached up to `PERK_BALANCE_CACHE_SEC`) |
| PATCH | `/v1/settings` *session* | `{ routing?: "cheapest"|"fastest"|"secure", notifications?: { [k]: bool } }` |
| GET | `/v1/balance` | `{ credits, reserved }` (reserved = held for running outputs) |
| GET | `/v1/activity` | last 100 ledger transactions: `{ kind, credits (delta), meta, at }` |

## API keys (agents)

| Method | Path | Body / notes |
|---|---|---|
| GET | `/v1/api-keys` | list (never includes the secret) |
| POST | `/v1/api-keys` *session* | `{ name, dailyCap?, totalCap? }` (credits) → 201 with `key` **shown once** |
| PATCH | `/v1/api-keys/:id` *session* | `{ name?, dailyCap?, totalCap?, killed? }` — `null` removes a cap; `killed:true` is the kill switch |
| DELETE | `/v1/api-keys/:id` *session* | revoke |

## SSH keys

`GET /v1/ssh-keys`, `POST /v1/ssh-keys { name, publicKey }` (OpenSSH line; ed25519/rsa≥2048/ecdsa; private keys rejected), `DELETE /v1/ssh-keys/:id`.

## Credits: deposits and refunds

1. Read `/v1/deposits/info` (`assets.usdc.enabled`, `assets.hype.enabled`, `treasury`, `minConfirmations`, limits in USD).
2. Send **USDC** (ERC-20 transfer) or **HYPE** (native transfer, the gas token on Elysium) from the signed-in wallet to `treasury`.
3. `POST /v1/deposits { txHash, asset: "usdc" | "hype" | "tsra" }` → 201 (`POST /v1/deposits/token { txHash }` is the same as `asset: "tsra"`). 409 `not_confirmed` means wait and retry.
   - USDC: a `Transfer` log of `USDC_ADDRESS` from **your** wallet to the treasury. Credits = USDC / `creditPriceUsdc`.
     Response `{ credited, asset: "usdc", usdc, receipt }`.
   - HYPE: the transaction itself must be from your wallet to the treasury with `value > 0` (transfers made inside a contract call
     are not detected). Priced at claim time with Hyperliquid `POST /info {"type":"allMids"}` → `HYPE`, minus `HYPE_PRICE_HAIRCUT`.
     The price used is stored on the deposit. Response `{ credited, asset: "hype", hype, priceUsd, usd, receipt }`.
     503 `price_unavailable` if the price cannot be fetched (nothing is credited; claim again later).
   - $TSRA: a `Transfer` log of `TOKEN_ADDRESS` from your wallet to the treasury. Priced from the pool in `TSRA_PRICE_POOL`
     (Uniswap v4 StateView `getSlot0`/`getLiquidity` by default; univ3/univ2 supported) with the quote side in USD (HYPE via
     Hyperliquid). Price used = min(spot, average of one-minute samples over `TSRA_TWAP_MINUTES`) × (1 − `TSRA_PRICE_HAIRCUT`).
     503 `price_source_not_configured` (no pool set), `price_warming_up` (fewer than `TSRA_TWAP_MIN_SAMPLES` samples),
     `price_unsafe` (in-range liquidity under `TSRA_MIN_POOL_USD`), `price_unavailable` (RPC or price feed down). Nothing is
     credited on a 503; claim again later. Response `{ credited, asset: "tsra", tsra, priceUsd, spotUsd, twapUsd, usd, receipt }`;
     the snapshot is stored on the deposit, its ledger entry and its receipt. Credits bought with $TSRA are recorded as lots.
   - All: success, ≥ `minConfirmations`, not used before, worth between `MIN_DEPOSIT_USDC` and `MAX_DEPOSIT_USDC` USD.
   - `asset: "khype" | "ubtc"` → 409 `coming_soon`.
4. `GET /v1/deposits/hype-price` → `{ mid, haircut, priceUsd, creditPriceUsdc }` (indicative; the claim fetches a fresh price).
5. `GET /v1/deposits` history: `{ txHash, asset, amount, usd, priceUsd?, credits, explorer }`.
6. `POST /v1/refunds { credits }` *session* → moves unused credits to the payout queue (status `pending`); `GET /v1/refunds`.

## Outputs (images, video, voice, 3D via fal.ai)

`POST /v1/outputs` (optional header `Idempotency-Key`)
```json
{ "model": "flux-schnell", "prompt": "a mint wave", "num_images": 1, "image_size": "square_hd" }
{ "model": "wan-2.6-video", "prompt": "...", "duration": 10 }
{ "model": "minimax-speech", "text": "Hello" }
{ "model": "trellis", "image_url": "https://..." }
```
→ 202 `{ id, status: "running", credits, ... }`. Credits are **reserved**, charged only on success, released on failure.
Poll `GET /v1/outputs/:id` until `status` is `completed` (`urls` holds the files) or `failed`. `GET /v1/outputs` lists recent ones.
`image_size` presets: square_hd, square, portrait_4_3, portrait_16_9, landscape_4_3, landscape_16_9.

## Uploads (images for 3D, stored on fal storage)

`POST /v1/uploads` with the **raw image bytes** as the body (any `Content-Type`; the type is detected from the file's magic bytes).
PNG, JPEG or WebP up to `UPLOAD_MAX_MB` (default 10). → 201 `{ id, url, contentType, bytes }`; pass `url` as `image_url`.
413 `too_large`, 415 `unsupported_type`, 503 `provider_not_configured` without `FAL_KEY`. `GET /v1/uploads` lists recent ones.

## GPU instances (Runpod)

| Method | Path | Body / notes |
|---|---|---|
| POST | `/v1/instances` | `{ gpu: "<id from /v1/gpus>", count?, image?, diskGb?, name? }` → 201. Needs an SSH key and credits for `POD_MIN_PREPAID_MIN` minutes |
| GET | `/v1/instances`, `/v1/instances/:id` | `{ status, ssh: { proxy, direct }, jupyter, creditsPerHour, charged, stopReason }` |
| POST | `/v1/instances/:id/stop` · `/start` · `/terminate` | |

Billing is per second while `running`, charged every minute. Pods stop automatically when the balance hits zero
(`stopReason: balance_empty`), when an agent key reaches its budget (`agent_budget`), or after `POD_IDLE_STOP_MIN`
minutes under `POD_IDLE_UTIL_PCT`% GPU use (`idle`). A pod that is not running within `POD_START_TIMEOUT_MIN` is terminated
at no charge. Stopped pods are terminated after `STOPPED_POD_TERMINATE_MIN` (the disk is wiped).

## Serverless (Runpod Serverless)

| Method | Path | Body / notes |
|---|---|---|
| GET | `/v1/serverless/pools` | `{ pools: [{ id, vramGb, gpus, creditsPerHour, creditsPerSecond }] }` (pool price = most expensive member × `SERVERLESS_MARKUP`) |
| POST | `/v1/serverless` | `{ source: "huggingface", model: "owner/repo", gpuPool, workersMax?, idleTimeout?, name? }` (vLLM worker `RUNPOD_VLLM_IMAGE`, env `MODEL_NAME`) or `{ source: "image", image: "owner/worker:tag", gpuPool, ... }` → 201. Workers min is always 0 |
| GET | `/v1/serverless`, `/v1/serverless/:id` | endpoints (deleted ones hidden from the list) |
| DELETE | `/v1/serverless/:id` | deletes it on Runpod |
| POST | `/v1/serverless/:id/run` | `{ input: {...} }` → 202 job `{ id, status, ... }` |
| POST | `/v1/serverless/:id/runsync` | `{ input: {...} }` → job with `output` when it finishes within Runpod's wait |
| GET | `/v1/serverless/jobs/:job` | refreshes from Runpod: `{ status, executionMs, delayMs, output, error, charged, receipt }` |
| POST | `/v1/serverless/jobs/:job/cancel` | |
| GET | `/v1/serverless/:id/jobs` | last 50 jobs |

Billing: when a job finishes, `ceil(executionTime / 1000)` seconds (min 1) × the endpoint's rate, once per job, with a
`serverless_seconds` receipt. Submitting needs a balance (and agent budget) covering `SERVERLESS_MIN_BALANCE_SECONDS`.
Open jobs are polled every 10 s in the background. Limits: `SERVERLESS_MAX_ENDPOINTS_PER_USER`, `SERVERLESS_MAX_WORKERS`.

## x402 (pay per request, no account)

`POST /v1/x402/outputs` with the same body as `/v1/outputs`.
- Without payment → **402** with header `PAYMENT-REQUIRED: base64(PaymentRequired)` (x402 v2, scheme `exact`). Same object in the body.
- Retry with header `PAYMENT-SIGNATURE: base64(PaymentPayload)` (legacy `X-PAYMENT` accepted) → server verifies and settles through the facilitator,
  then returns **202** with the output and header `PAYMENT-RESPONSE: base64(SettlementResponse)`.
The paid amount is booked as credits on the payer's wallet account (they can sign in later to see it).

## MCP

- HTTP: `POST /mcp` (streamable HTTP, stateless, JSON responses) with `Authorization: Bearer tsra_live_...`.
- stdio: `TENSORA_API_KEY=tsra_live_... DATABASE_URL=... npm run mcp:stdio`.
Tools: `get_balance`, `list_models`, `create_output`, `get_output`, `list_gpus`, `rent_gpu`, `list_instances`, `stop_instance`.

Example client config:
```json
{ "mcpServers": { "tensora": { "type": "http", "url": "https://entertensora.com/mcp", "headers": { "Authorization": "Bearer tsra_live_..." } } } }
```

## Admin (wallets in `ADMIN_ADDRESSES`, session only)

`GET /v1/admin/withdrawals`, `POST /v1/admin/withdrawals/:id { status: "paid", payoutTx }` or `{ status: "rejected", note }` (rejected credits go back to the user).

$TSRA burns (the server holds no keys):
- `GET /v1/admin/burns` → public burn data plus `treasury`, `token`, `decimals`, `pendingRaw` and every batch.
- `POST /v1/admin/burns/run` → queue spent $TSRA now instead of waiting for the hourly job.
- `POST /v1/admin/burns { txHash }` → 201 after checking onchain: success, confirmations, a `Transfer` of `TOKEN_ADDRESS` from
  `TREASURY_ADDRESS` to `BURN_ADDRESS`. Marks pending batches burned, oldest first, as far as the amount covers them. 400 if the
  transfer is smaller than the oldest pending batch, 409 if the hash was already recorded.

## Webhooks

`POST /v1/webhooks/fal/:FAL_WEBHOOK_SECRET` — used by fal.ai. The payload is treated only as a hint; the server re-reads the status through the authenticated API.

## Token

Every token endpoint returns 409 `token_not_launched` until `TOKEN_ADDRESS` is set. `/v1/token/earn` returns 501: there is no Earn.

- **Burns.** Credits bought with $TSRA are spent first (FIFO across a user's lots). Spending is credits moved to revenue on the
  user's ledger transactions, counted from their first $TSRA deposit. Every hour the $TSRA behind newly spent lot credits
  (lot tokens × spent / lot credits, rounded down) is queued as a burn batch. Admins burn it as described above.
- **Holder perks.** `PERK_TIERS` (JSON, empty = off) maps `balanceOf` to `discountPct` (capped at `PERK_MAX_DISCOUNT_PCT`) and
  `freeImagesPerDay`. The discount applies to outputs (price held and charged), GPU metering and serverless jobs, and is written to
  the receipt as `tsraDiscountPct`. A free daily image is charged 0 and marked `tsraFreeDaily`; if it fails, it is given back.
  If the balance cannot be read, no perks apply.
