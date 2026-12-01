-- Phase 3: HYPE deposits, user uploads to fal storage, Runpod Serverless endpoints.

-- Deposits can now be USDC (ERC-20 Transfer log) or native HYPE (tx value, log_index = -1).
-- kind: usdc | hype. price_usd: HYPE/USD used after the haircut (null for USDC). usd_value: USD value credited.
ALTER TABLE deposits ADD COLUMN kind TEXT NOT NULL DEFAULT 'usdc';
ALTER TABLE deposits ADD COLUMN price_usd NUMERIC(20,8);
ALTER TABLE deposits ADD COLUMN usd_value NUMERIC(20,6);

CREATE TABLE uploads (
  id           TEXT PRIMARY KEY,                     -- upl_...
  user_id      BIGINT NOT NULL REFERENCES users(id),
  content_type TEXT NOT NULL,
  bytes        INTEGER NOT NULL,
  sha256       TEXT NOT NULL,
  url          TEXT NOT NULL,                        -- https URL on fal storage
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX uploads_user ON uploads(user_id, created_at DESC);

CREATE TABLE serverless_endpoints (
  id                   TEXT PRIMARY KEY,             -- sle_...
  user_id              BIGINT NOT NULL REFERENCES users(id),
  name                 TEXT NOT NULL,
  source               TEXT NOT NULL,                -- image | huggingface
  image                TEXT NOT NULL,
  model                TEXT,                         -- Hugging Face repo id for the vLLM worker
  gpu_pool             TEXT NOT NULL,
  workers_max          INTEGER NOT NULL,
  idle_timeout         INTEGER NOT NULL,
  provider_endpoint_id TEXT,
  cost_per_hour        NUMERIC(12,6) NOT NULL,       -- Runpod serverless list price per worker-hour (USD)
  rate_per_sec         BIGINT NOT NULL,              -- micro-credits we charge per execution second
  status               TEXT NOT NULL,                -- active | deleted | failed
  charged_total        BIGINT NOT NULL DEFAULT 0,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX serverless_endpoints_user ON serverless_endpoints(user_id, created_at DESC);

CREATE TABLE serverless_jobs (
  id               TEXT PRIMARY KEY,                 -- slj_...
  endpoint_id      TEXT NOT NULL REFERENCES serverless_endpoints(id),
  user_id          BIGINT NOT NULL REFERENCES users(id),
  api_key_id       BIGINT REFERENCES api_keys(id),
  provider_job_id  TEXT,
  status           TEXT NOT NULL,                    -- IN_QUEUE | IN_PROGRESS | COMPLETED | FAILED | CANCELLED | TIMED_OUT
  execution_ms     BIGINT,
  delay_ms         BIGINT,
  charged          BIGINT NOT NULL DEFAULT 0,
  output           JSONB,
  error            TEXT,
  receipt_id       TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX serverless_jobs_open ON serverless_jobs(status) WHERE status IN ('IN_QUEUE','IN_PROGRESS');
CREATE INDEX serverless_jobs_user ON serverless_jobs(user_id, created_at DESC);
