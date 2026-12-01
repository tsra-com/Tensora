-- Tensora schema v1. Amounts are integer micro-credits (1 credit = 1,000,000 units) unless noted.

CREATE TABLE users (
  id            BIGSERIAL PRIMARY KEY,
  address       TEXT NOT NULL UNIQUE,              -- lowercase 0x address
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  settings      JSONB NOT NULL DEFAULT '{}'::jsonb -- routing preference, daily cap, notifications
);

CREATE TABLE siwe_nonces (
  nonce       TEXT PRIMARY KEY,
  expires_at  TIMESTAMPTZ NOT NULL,
  used_at     TIMESTAMPTZ
);

CREATE TABLE api_keys (
  id             BIGSERIAL PRIMARY KEY,
  user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name           TEXT NOT NULL,
  prefix         TEXT NOT NULL,                    -- first characters, shown in lists
  key_hash       TEXT NOT NULL UNIQUE,             -- sha256(key) hex
  daily_cap      BIGINT,                           -- micro-credits, null = no cap
  total_cap      BIGINT,
  killed         BOOLEAN NOT NULL DEFAULT false,   -- kill switch
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at   TIMESTAMPTZ,
  revoked_at     TIMESTAMPTZ
);
CREATE INDEX api_keys_user ON api_keys(user_id);

-- Double-entry ledger. Every transaction's entries sum to zero.
CREATE TABLE ledger_txns (
  id               BIGSERIAL PRIMARY KEY,
  idempotency_key  TEXT NOT NULL UNIQUE,
  kind             TEXT NOT NULL,                  -- deposit, reserve, settle, release, refund_request, payout, x402, adjust
  user_id          BIGINT REFERENCES users(id),
  api_key_id       BIGINT REFERENCES api_keys(id),
  meta             JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ledger_txns_user ON ledger_txns(user_id, created_at);

CREATE TABLE ledger_entries (
  id       BIGSERIAL PRIMARY KEY,
  txn_id   BIGINT NOT NULL REFERENCES ledger_txns(id),
  account  TEXT NOT NULL,                          -- user:<id> | hold:<id> | system:<name>
  amount   BIGINT NOT NULL                         -- positive = credit to account, negative = debit
);
CREATE INDEX ledger_entries_account ON ledger_entries(account);
CREATE INDEX ledger_entries_txn ON ledger_entries(txn_id);

-- Materialized balances, updated in the same transaction as entries.
-- User and hold accounts can never go negative.
CREATE TABLE balances (
  account  TEXT PRIMARY KEY,
  amount   BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT non_negative_user CHECK (account LIKE 'system:%' OR amount >= 0)
);

CREATE TABLE deposits (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id),
  chain_id      INTEGER NOT NULL,
  tx_hash       TEXT NOT NULL,
  log_index     INTEGER NOT NULL,
  asset         TEXT NOT NULL,
  amount_raw    NUMERIC(78,0) NOT NULL,            -- token units
  credits       BIGINT NOT NULL,                   -- micro-credits granted
  block_number  BIGINT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (chain_id, tx_hash, log_index)
);

CREATE TABLE withdrawals (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id),
  credits      BIGINT NOT NULL,
  usdc_amount  NUMERIC(20,6) NOT NULL,
  to_address   TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending',    -- pending | paid | rejected
  payout_tx    TEXT,
  note         TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE models (
  id             TEXT PRIMARY KEY,                 -- our id, e.g. flux-schnell
  name           TEXT NOT NULL,
  type           TEXT NOT NULL,                    -- image | video | voice | 3d
  provider       TEXT NOT NULL DEFAULT 'fal',
  provider_model TEXT,                             -- fal endpoint id, null if unmapped
  unit           TEXT NOT NULL,                    -- human readable unit
  list_price     BIGINT NOT NULL,                  -- micro-credits per unit (listed price)
  provider_cost_usd NUMERIC(12,6),                 -- what the provider charges us per unit (USD)
  enabled        BOOLEAN NOT NULL DEFAULT true,
  description    TEXT NOT NULL DEFAULT '',
  note           TEXT
);

CREATE TABLE outputs (
  id               TEXT PRIMARY KEY,               -- out_...
  user_id          BIGINT NOT NULL REFERENCES users(id),
  api_key_id       BIGINT REFERENCES api_keys(id),
  model_id         TEXT NOT NULL REFERENCES models(id),
  input            JSONB NOT NULL,
  units            NUMERIC(12,3) NOT NULL,
  price            BIGINT NOT NULL,                -- micro-credits charged on success
  status           TEXT NOT NULL,                  -- queued | running | completed | failed
  provider_request TEXT,
  status_url       TEXT,
  response_url     TEXT,
  result           JSONB,
  urls             JSONB NOT NULL DEFAULT '[]'::jsonb,
  error            TEXT,
  receipt_id       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX outputs_user ON outputs(user_id, created_at DESC);
CREATE INDEX outputs_open ON outputs(status) WHERE status IN ('queued','running');

CREATE TABLE ssh_keys (
  id           BIGSERIAL PRIMARY KEY,
  user_id      BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         TEXT NOT NULL,
  public_key   TEXT NOT NULL,
  fingerprint  TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint)
);

CREATE TABLE instances (
  id               TEXT PRIMARY KEY,               -- ins_...
  user_id          BIGINT NOT NULL REFERENCES users(id),
  api_key_id       BIGINT REFERENCES api_keys(id),
  gpu_type         TEXT NOT NULL,
  gpu_count        INTEGER NOT NULL DEFAULT 1,
  provider_pod_id  TEXT,
  status           TEXT NOT NULL,                  -- provisioning | running | stopped | terminated | failed
  provider_status  TEXT,
  cost_per_hour    NUMERIC(12,6),                  -- provider USD/hr reported by Runpod
  rate_per_sec     BIGINT,                         -- micro-credits per second we charge
  ssh              JSONB,
  jupyter_url      TEXT,
  last_metered_at  TIMESTAMPTZ,
  running_since    TIMESTAMPTZ,
  idle_since       TIMESTAMPTZ,
  stopped_at       TIMESTAMPTZ,
  charged_total    BIGINT NOT NULL DEFAULT 0,
  stop_reason      TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX instances_user ON instances(user_id, created_at DESC);
CREATE INDEX instances_open ON instances(status) WHERE status IN ('provisioning','running','stopped');

CREATE TABLE receipts (
  id          TEXT PRIMARY KEY,                    -- rcp_...
  user_id     BIGINT REFERENCES users(id),
  kind        TEXT NOT NULL,                       -- output | gpu_seconds | deposit | x402
  body        JSONB NOT NULL,                      -- canonical receipt body
  leaf        TEXT NOT NULL,                       -- 0x sha256(canonical JSON)
  hour        TIMESTAMPTZ NOT NULL,                -- UTC hour bucket
  root_id     BIGINT,
  proof       JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX receipts_hour ON receipts(hour) WHERE root_id IS NULL;

CREATE TABLE receipt_roots (
  id         BIGSERIAL PRIMARY KEY,
  hour       TIMESTAMPTZ NOT NULL UNIQUE,
  root       TEXT NOT NULL,
  count      INTEGER NOT NULL,
  tree       JSONB NOT NULL,                       -- StandardMerkleTree dump
  chain_tx   TEXT,                                 -- set once posted onchain (phase 2)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE x402_payments (
  id            BIGSERIAL PRIMARY KEY,
  payer         TEXT NOT NULL,
  network       TEXT NOT NULL,
  amount        NUMERIC(78,0) NOT NULL,
  nonce_key     TEXT NOT NULL UNIQUE,              -- replay protection (authorization nonce / permit2 nonce)
  transaction   TEXT,
  resource      TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
