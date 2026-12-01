# Tensora API reference (v1)

Base URL: same origin as the website (the server serves both), e.g. `https://app.tensora.example`.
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
| GET | `/v1/token` | 409 `token_not_launched` until `TOKEN_ADDRESS` is set |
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
| GET | `/v1/me` | `{ id, address, credits, reserved, settings, admin, via }` |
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

1. Read `/v1/deposits/info`. Send USDC on that chain from the signed-in wallet to `treasury`.
2. `POST /v1/deposits { txHash }` → 201 `{ credited, usdc, receipt }`. 409 `not_confirmed` means wait and retry.
   The server checks: tx succeeded, ≥ `minConfirmations`, a USDC `Transfer` from **your** wallet to the treasury, not used before.
   Credits = USDC / `creditPriceUsdc`.
3. `GET /v1/deposits` history with explorer links.
4. `POST /v1/refunds { credits }` *session* → moves unused credits to the payout queue (status `pending`); `GET /v1/refunds`.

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
{ "mcpServers": { "tensora": { "type": "http", "url": "https://app.tensora.example/mcp", "headers": { "Authorization": "Bearer tsra_live_..." } } } }
```

## Admin (wallets in `ADMIN_ADDRESSES`, session only)

`GET /v1/admin/withdrawals`, `POST /v1/admin/withdrawals/:id { status: "paid", payoutTx }` or `{ status: "rejected", note }` (rejected credits go back to the user).

## Webhooks

`POST /v1/webhooks/fal/:FAL_WEBHOOK_SECRET` — used by fal.ai. The payload is treated only as a hint; the server re-reads the status through the authenticated API.

## Token (phase 2)

`/v1/token`, `/v1/token/burns`, `/v1/token/earn`, `/v1/deposits/token` return 409 `token_not_launched` until `TOKEN_ADDRESS` is set, then 501 until the contracts ship.
