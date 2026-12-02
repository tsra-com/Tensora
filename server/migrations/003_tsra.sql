-- $TSRA: pay for credits with the token, burn the token behind used credits, holder perks.

-- Price samples for the TWAP guard (one per minute from the price job).
CREATE TABLE tsra_price_samples (
  id            BIGSERIAL PRIMARY KEY,
  pool          TEXT NOT NULL,
  price_usd     NUMERIC(38,18) NOT NULL,     -- USD per 1 TSRA
  liquidity_usd NUMERIC(24,2) NOT NULL,      -- in-range liquidity value
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tsra_price_samples_time ON tsra_price_samples(pool, created_at DESC);

-- Credits bought with TSRA. Spent first (FIFO) so the TSRA behind them can be burned.
CREATE TABLE tsra_lots (
  id            BIGSERIAL PRIMARY KEY,
  user_id       BIGINT NOT NULL REFERENCES users(id),
  deposit_id    BIGINT NOT NULL REFERENCES deposits(id),
  credits_total BIGINT NOT NULL,             -- micro-credits granted
  credits_left  BIGINT NOT NULL CHECK (credits_left >= 0),
  tsra_raw      NUMERIC(78,0) NOT NULL,      -- token units received for this lot
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tsra_lots_open ON tsra_lots(user_id, id) WHERE credits_left > 0;

-- Per user: credits consumed (revenue) already attributed to lots.
CREATE TABLE tsra_burn_state (
  user_id       BIGINT PRIMARY KEY REFERENCES users(id),
  consumed_seen BIGINT NOT NULL
);

CREATE TABLE tsra_burn_batches (
  id            BIGSERIAL PRIMARY KEY,
  status        TEXT NOT NULL DEFAULT 'pending',   -- pending | burned
  tsra_raw      NUMERIC(78,0) NOT NULL,
  credits       BIGINT NOT NULL,
  burn_tx       TEXT,                              -- one burn tx can cover several batches
  burned_raw    NUMERIC(78,0),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  burned_at     TIMESTAMPTZ
);

CREATE INDEX tsra_burn_batches_tx ON tsra_burn_batches(burn_tx);

-- Credits consumed out of a lot, and the TSRA behind them.
CREATE TABLE tsra_consumption (
  id            BIGSERIAL PRIMARY KEY,
  lot_id        BIGINT NOT NULL REFERENCES tsra_lots(id),
  credits       BIGINT NOT NULL,
  tsra_raw      NUMERIC(78,0) NOT NULL,
  batch_id      BIGINT REFERENCES tsra_burn_batches(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tsra_consumption_unbatched ON tsra_consumption(id) WHERE batch_id IS NULL;

-- Free daily image outputs used, per UTC day.
CREATE TABLE perk_usage (
  user_id       BIGINT NOT NULL REFERENCES users(id),
  day           DATE NOT NULL,
  free_images   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

ALTER TABLE outputs ADD COLUMN discount_pct INTEGER NOT NULL DEFAULT 0;
ALTER TABLE outputs ADD COLUMN free_perk BOOLEAN NOT NULL DEFAULT false;

-- $TSRA trades far below $0.01, so the price snapshot needs more precision than HYPE did.
ALTER TABLE deposits ALTER COLUMN price_usd TYPE NUMERIC(38,18);
