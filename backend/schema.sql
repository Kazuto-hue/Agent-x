-- =====================================================================
-- Shadow Monarch — PostgreSQL Schema
-- BotLifeMatters | Mini-SIH 2026
-- =====================================================================

-- Users & agent sessions
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,               -- puter_{puterUserId}
  username      TEXT NOT NULL,
  rank          VARCHAR(2) NOT NULL DEFAULT 'E',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_login    TIMESTAMPTZ
);

-- Per-user guardrail policies
CREATE TABLE IF NOT EXISTS guardrail_policies (
  user_id                   TEXT PRIMARY KEY REFERENCES users(id),
  daily_limit_algo          NUMERIC(18,6) NOT NULL DEFAULT 50,
  monthly_limit_algo        NUMERIC(18,6) NOT NULL DEFAULT 1000,
  single_tx_limit_algo      NUMERIC(18,6) NOT NULL DEFAULT 5,
  per_domain_daily_limit    NUMERIC(18,6) NOT NULL DEFAULT 10,
  allowed_domains           TEXT[],            -- NULL = allow all
  blocked_domains           TEXT[] NOT NULL DEFAULT '{}',
  kill_switch_active        BOOLEAN NOT NULL DEFAULT FALSE,
  enabled                   BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Spending ledger (daily + monthly totals)
CREATE TABLE IF NOT EXISTS spending_ledger (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  amount_algo   NUMERIC(18,6) NOT NULL,
  tx_id         TEXT,
  request_id    TEXT,
  target_url    TEXT,
  domain        TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_spending_user_date ON spending_ledger (user_id, created_at);

-- Full audit log
CREATE TABLE IF NOT EXISTS audit_log (
  id            TEXT PRIMARY KEY,
  user_id       TEXT,
  event         TEXT NOT NULL,
  tx_id         TEXT,
  request_id    TEXT,
  target_url    TEXT,
  amount_algo   NUMERIC(18,6),
  status_code   INT,
  duration_ms   INT,
  metadata      JSONB,
  ip_address    TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_user      ON audit_log (user_id, created_at DESC);
CREATE INDEX idx_audit_tx        ON audit_log (tx_id);
CREATE INDEX idx_audit_event     ON audit_log (event, created_at DESC);

-- Algorand transaction cache (avoid redundant indexer calls)
CREATE TABLE IF NOT EXISTS tx_cache (
  tx_id           TEXT PRIMARY KEY,
  sender          TEXT NOT NULL,
  recipient       TEXT NOT NULL,
  amount_algo     NUMERIC(18,6) NOT NULL,
  confirmed_round BIGINT,
  note            TEXT,
  verified        BOOLEAN NOT NULL DEFAULT FALSE,
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Agent connected wallet addresses
CREATE TABLE IF NOT EXISTS connected_wallets (
  id            SERIAL PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  address       TEXT NOT NULL,
  network       TEXT NOT NULL DEFAULT 'testnet',
  label         TEXT,
  connected_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, address)
);

-- Active agent quests / tasks
CREATE TABLE IF NOT EXISTS agent_quests (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  name          TEXT NOT NULL,
  description   TEXT,
  status        TEXT NOT NULL DEFAULT 'PENDING',  -- PENDING, EXECUTING, COMPLETED, FAILED
  color         TEXT DEFAULT 'cyan',
  metric_label  TEXT,
  metric_value  TEXT,
  started_at    TIMESTAMPTZ,
  completed_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
