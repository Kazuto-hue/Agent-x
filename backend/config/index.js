/**
 * config.js — Environment Configuration
 * All env vars in one place; never hardcode secrets.
 */

require("dotenv").config();

module.exports = {
  NODE_ENV: process.env.NODE_ENV || "development",
  PORT: parseInt(process.env.PORT, 10) || 5000,

  // Database
  DATABASE_URL:
    process.env.DATABASE_URL ||
    "postgresql://shadow_user:shadow_pass@localhost:5432/shadow_monarch",

  // Redis
  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",

  // JWT
  JWT_SECRET: process.env.JWT_SECRET || "CHANGE_ME_shadow_monarch_jwt_secret",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "24h",
  REFRESH_TOKEN_SECRET:
    process.env.REFRESH_TOKEN_SECRET ||
    "CHANGE_ME_shadow_monarch_refresh_secret",
  REFRESH_TOKEN_EXPIRES_IN: process.env.REFRESH_TOKEN_EXPIRES_IN || "7d",

  // CORS
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
    .split(",")
    .map((o) => o.trim()),

  // Algorand
  ALGORAND_NETWORK: process.env.ALGORAND_NETWORK || "testnet", // testnet | mainnet
  ALGORAND_NODE_URL:
    process.env.ALGORAND_NODE_URL || "https://testnet-api.algonode.cloud",
  ALGORAND_INDEXER_URL:
    process.env.ALGORAND_INDEXER_URL ||
    "https://testnet-idx.algonode.cloud",

  // x402 Payment Middleware
  X402_DEFAULT_BUDGET_ALGO:
    parseFloat(process.env.X402_DEFAULT_BUDGET_ALGO) || 10.0, // Default per-agent budget in ALGO
  X402_MAX_SINGLE_PAYMENT_ALGO:
    parseFloat(process.env.X402_MAX_SINGLE_PAYMENT_ALGO) || 1.0, // Max per-request
  X402_AUDIT_LOG_ENABLED: process.env.X402_AUDIT_LOG_ENABLED !== "false",

  // Agent defaults
  AGENT_DEFAULT_EXP: parseInt(process.env.AGENT_DEFAULT_EXP, 10) || 0,
  AGENT_DEFAULT_LEVEL: parseInt(process.env.AGENT_DEFAULT_LEVEL, 10) || 1,
};
