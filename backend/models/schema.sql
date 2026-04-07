-- ============================================================
-- Shadow Monarch System — PostgreSQL Schema
-- Agent-X | BotLifeMatters | x402 Middleware
-- ============================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Users (Agents) ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username        VARCHAR(64)  NOT NULL UNIQUE,
    email           VARCHAR(255) NOT NULL UNIQUE,
    password_hash   TEXT         NOT NULL,
    role            VARCHAR(32)  NOT NULL DEFAULT 'agent',  -- agent | admin
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── Agent Profiles (Dashboard Stats) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS agent_profiles (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    agent_name      VARCHAR(128) NOT NULL DEFAULT 'Agent',
    level           INT          NOT NULL DEFAULT 1,
    exp             INT          NOT NULL DEFAULT 0,
    exp_to_next     INT          NOT NULL DEFAULT 1000,
    rank            VARCHAR(64)  NOT NULL DEFAULT 'E-Rank Hunter',
    class           VARCHAR(64)  NOT NULL DEFAULT 'Shadow Soldier',

    -- Stat attributes (0–100)
    strength        INT          NOT NULL DEFAULT 10 CHECK (strength BETWEEN 0 AND 100),
    intelligence    INT          NOT NULL DEFAULT 10 CHECK (intelligence BETWEEN 0 AND 100),
    agility         INT          NOT NULL DEFAULT 10 CHECK (agility BETWEEN 0 AND 100),
    endurance       INT          NOT NULL DEFAULT 10 CHECK (endurance BETWEEN 0 AND 100),
    mana            INT          NOT NULL DEFAULT 10 CHECK (mana BETWEEN 0 AND 100),
    charisma        INT          NOT NULL DEFAULT 10 CHECK (charisma BETWEEN 0 AND 100),

    -- Skill points
    available_points INT         NOT NULL DEFAULT 0,

    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (user_id)
);

-- ─── Skills ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS skills (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name            VARCHAR(128) NOT NULL,
    rank            VARCHAR(16)  NOT NULL DEFAULT 'E',  -- S/A/B/C/D/E
    description     TEXT,
    unlocked_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── Algorand Wallets ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS wallets (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    address         VARCHAR(64)  NOT NULL UNIQUE,
    label           VARCHAR(128) DEFAULT 'Primary Wallet',
    network         VARCHAR(16)  NOT NULL DEFAULT 'testnet',
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    connected_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, address)
);

-- ─── Spending Policies (Guardrails for AI Agents) ────────────────────────────
CREATE TABLE IF NOT EXISTS spending_policies (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_id       UUID         REFERENCES wallets(id) ON DELETE SET NULL,
    daily_limit_algo    NUMERIC(18, 6) NOT NULL DEFAULT 5.0,
    monthly_limit_algo  NUMERIC(18, 6) NOT NULL DEFAULT 100.0,
    per_request_limit_algo NUMERIC(18, 6) NOT NULL DEFAULT 1.0,
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (user_id)
);

-- ─── x402 Payment Transactions (Audit Trail) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS payment_transactions (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_id       UUID         REFERENCES wallets(id) ON DELETE SET NULL,

    -- x402 specific fields
    txn_id          VARCHAR(128) UNIQUE,          -- Algorand transaction ID
    target_url      TEXT         NOT NULL,         -- API endpoint that triggered 402
    amount_algo     NUMERIC(18, 6) NOT NULL,
    amount_microalgo BIGINT      NOT NULL,
    status          VARCHAR(32)  NOT NULL DEFAULT 'pending',  -- pending|confirmed|failed|rejected
    rejection_reason TEXT,

    -- x402 protocol fields
    payment_details JSONB,                         -- Raw 402 response details
    resubmit_status VARCHAR(32) DEFAULT 'pending', -- pending|success|failed

    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    confirmed_at    TIMESTAMPTZ
);

-- ─── API Quests (Finance page quests) ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS quests (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title           VARCHAR(256) NOT NULL,
    description     TEXT,
    reward_exp      INT          NOT NULL DEFAULT 0,
    reward_algo     NUMERIC(18, 6) DEFAULT 0,
    status          VARCHAR(32)  NOT NULL DEFAULT 'active', -- active|completed|failed
    difficulty      VARCHAR(16)  NOT NULL DEFAULT 'normal', -- easy|normal|hard|legendary
    expires_at      TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── Diagnostics / System Logs ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS system_logs (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         REFERENCES users(id) ON DELETE SET NULL,
    event_type      VARCHAR(64)  NOT NULL,  -- auth|payment|api_call|error
    message         TEXT         NOT NULL,
    metadata        JSONB,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── Refresh Tokens ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash      TEXT         NOT NULL UNIQUE,
    expires_at      TIMESTAMPTZ  NOT NULL,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ─── Indexes ──────────────────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_agent_profiles_user ON agent_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_address ON wallets(address);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_quests_user ON quests(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_user ON system_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_system_logs_event ON system_logs(event_type);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id);

-- ─── Updated-at trigger ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_users_updated
    BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER trg_agent_profiles_updated
    BEFORE UPDATE ON agent_profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE OR REPLACE TRIGGER trg_spending_policies_updated
    BEFORE UPDATE ON spending_policies FOR EACH ROW EXECUTE FUNCTION update_updated_at();
