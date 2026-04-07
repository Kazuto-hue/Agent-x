/**
 * Environment Configuration
 * All app-wide constants and secrets sourced from .env
 */

import dotenv from 'dotenv';
dotenv.config();

export const config = {
  // ── Server ──────────────────────────────────────
  PORT: parseInt(process.env.PORT || '4000', 10),
  NODE_ENV: process.env.NODE_ENV || 'development',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',

  // ── JWT Auth ─────────────────────────────────────
  JWT_SECRET: process.env.JWT_SECRET || 'shadow-monarch-secret-change-in-prod',
  JWT_EXPIRY: process.env.JWT_EXPIRY || '8h',
  REFRESH_TOKEN_EXPIRY: process.env.REFRESH_TOKEN_EXPIRY || '7d',

  // ── Puter Auth ────────────────────────────────────
  PUTER_APP_ID: process.env.PUTER_APP_ID || '',

  // ── Algorand ──────────────────────────────────────
  ALGO_NETWORK: process.env.ALGO_NETWORK || 'testnet',          // 'testnet' | 'mainnet'
  ALGO_NODE_URL: process.env.ALGO_NODE_URL || 'https://testnet-api.algonode.cloud',
  ALGO_INDEXER_URL: process.env.ALGO_INDEXER_URL || 'https://testnet-idx.algonode.cloud',
  ALGO_AGENT_MNEMONIC: process.env.ALGO_AGENT_MNEMONIC || '',   // Agent wallet mnemonic (keep secret!)

  // ── x402 Protocol ─────────────────────────────────
  X402_DEFAULT_TIMEOUT_MS: parseInt(process.env.X402_DEFAULT_TIMEOUT_MS || '30000', 10),
  X402_MAX_RETRIES: parseInt(process.env.X402_MAX_RETRIES || '3', 10),

  // ── Spending Guardrails ───────────────────────────
  GUARDRAIL_DEFAULT_DAILY_LIMIT_ALGO: parseFloat(process.env.GUARDRAIL_DEFAULT_DAILY_LIMIT_ALGO || '50'),
  GUARDRAIL_DEFAULT_SINGLE_TX_LIMIT_ALGO: parseFloat(process.env.GUARDRAIL_DEFAULT_SINGLE_TX_LIMIT_ALGO || '5'),
  GUARDRAIL_DEFAULT_MONTHLY_LIMIT_ALGO: parseFloat(process.env.GUARDRAIL_DEFAULT_MONTHLY_LIMIT_ALGO || '1000'),

  // ── Database ──────────────────────────────────────
  DATABASE_URL: process.env.DATABASE_URL || 'postgresql://postgres:password@localhost:5432/shadow_monarch',

  // ── Redis ─────────────────────────────────────────
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  REDIS_CACHE_TTL: parseInt(process.env.REDIS_CACHE_TTL || '60', 10), // seconds

  // ── LangChain Agent ───────────────────────────────
  LANGCHAIN_API_KEY: process.env.LANGCHAIN_API_KEY || '',
  OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
};
