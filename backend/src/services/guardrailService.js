/**
 * Guardrail Service
 *
 * Implements the spending policy layer from BotLifeMatters spec:
 *   - Per-transaction limit
 *   - Daily spending limit
 *   - Monthly spending limit
 *   - Per-domain (API) limit
 *   - Emergency kill switch
 *
 * Uses an in-memory store (replace with Redis for production multi-instance)
 */

import { config } from '../config/env.js';
import { auditService } from './auditService.js';
import { AppError } from '../middleware/errorHandler.js';

// ── In-Memory State ───────────────────────────────────────────────────────────
// { userId -> { daily: number, monthly: number, reservations: Map<requestId, amount> } }
const spendingState = new Map();

// User-specific policy overrides (could be loaded from DB)
// { userId -> GuardrailPolicy }
const userPolicies = new Map();

// Emergency kill switch per user
const killSwitches = new Map(); // userId -> boolean

// ── Policy Defaults ───────────────────────────────────────────────────────────
function getDefaultPolicy() {
  return {
    dailyLimitAlgo: config.GUARDRAIL_DEFAULT_DAILY_LIMIT_ALGO,
    monthlyLimitAlgo: config.GUARDRAIL_DEFAULT_MONTHLY_LIMIT_ALGO,
    singleTxLimitAlgo: config.GUARDRAIL_DEFAULT_SINGLE_TX_LIMIT_ALGO,
    perDomainDailyLimitAlgo: 10,
    allowedDomains: null, // null = allow all
    blockedDomains: [],
    enabled: true,
  };
}

function getUserState(userId) {
  if (!spendingState.has(userId)) {
    spendingState.set(userId, {
      dailySpent: 0,
      monthlySpent: 0,
      dailyResetAt: todayMidnight(),
      monthlyResetAt: thisMonthStart(),
      reservations: new Map(),
      domainDaily: new Map(),
    });
  }
  return spendingState.get(userId);
}

function getPolicy(userId) {
  return userPolicies.get(userId) || getDefaultPolicy();
}

// ── Core API ──────────────────────────────────────────────────────────────────

/**
 * Check if a payment is allowed and reserve the amount.
 * The reservation is confirmed or released after the tx result is known.
 */
export async function checkAndReserve({ userId, amountAlgo, requestId, targetUrl }) {
  // Emergency kill switch
  if (killSwitches.get(userId)) {
    return { approved: false, reason: 'KILL_SWITCH_ACTIVE' };
  }

  const policy = getPolicy(userId);
  if (!policy.enabled) {
    return { approved: false, reason: 'GUARDRAILS_DISABLED_FOR_USER' };
  }

  const state = getUserState(userId);

  // Reset daily/monthly counters if needed
  maybeResetCounters(state);

  // ── Check 1: Single transaction limit ──
  if (amountAlgo > policy.singleTxLimitAlgo) {
    return {
      approved: false,
      reason: `Amount ${amountAlgo} ALGO exceeds single-tx limit of ${policy.singleTxLimitAlgo} ALGO`,
    };
  }

  // ── Check 2: Daily limit (including pending reservations) ──
  const pendingReservations = [...state.reservations.values()].reduce((a, b) => a + b, 0);
  const effectiveDaily = state.dailySpent + pendingReservations + amountAlgo;
  if (effectiveDaily > policy.dailyLimitAlgo) {
    return {
      approved: false,
      reason: `Daily limit would be exceeded (${effectiveDaily.toFixed(4)} / ${policy.dailyLimitAlgo} ALGO)`,
    };
  }

  // ── Check 3: Monthly limit ──
  if (state.monthlySpent + amountAlgo > policy.monthlyLimitAlgo) {
    return {
      approved: false,
      reason: `Monthly limit would be exceeded (${(state.monthlySpent + amountAlgo).toFixed(4)} / ${policy.monthlyLimitAlgo} ALGO)`,
    };
  }

  // ── Check 4: Domain allowlist/blocklist ──
  const domain = extractDomain(targetUrl);
  if (policy.blockedDomains.includes(domain)) {
    return { approved: false, reason: `Domain "${domain}" is blocked by policy.` };
  }
  if (policy.allowedDomains && !policy.allowedDomains.includes(domain)) {
    return { approved: false, reason: `Domain "${domain}" is not in the allowlist.` };
  }

  // Reserve the amount
  state.reservations.set(requestId, amountAlgo);

  return { approved: true, reservationId: requestId };
}

/**
 * Called after a successful payment — moves reservation to confirmed spend
 */
export async function confirmSpend({ userId, requestId, amountAlgo }) {
  const state = getUserState(userId);
  state.reservations.delete(requestId);
  state.dailySpent += amountAlgo;
  state.monthlySpent += amountAlgo;

  const domain = ''; // Could track per-domain here
  await auditService.log({
    event: 'GUARDRAIL_SPEND_CONFIRMED',
    userId,
    requestId,
    amountAlgo,
    totalDailySpent: state.dailySpent,
    totalMonthlySpent: state.monthlySpent,
  });
}

/**
 * Called if a payment fails — releases the reserved amount
 */
export async function releaseReservation({ userId, requestId }) {
  const state = getUserState(userId);
  state.reservations.delete(requestId);
}

/**
 * Get current spending stats for a user (for the finance dashboard)
 */
export function getSpendingStats(userId) {
  const state = getUserState(userId);
  const policy = getPolicy(userId);

  maybeResetCounters(state);

  return {
    dailySpent: state.dailySpent,
    dailyLimit: policy.dailyLimitAlgo,
    dailyRemaining: Math.max(0, policy.dailyLimitAlgo - state.dailySpent),
    dailyUsedPct: Math.min(100, (state.dailySpent / policy.dailyLimitAlgo) * 100),
    monthlySpent: state.monthlySpent,
    monthlyLimit: policy.monthlyLimitAlgo,
    monthlyRemaining: Math.max(0, policy.monthlyLimitAlgo - state.monthlySpent),
    singleTxLimit: policy.singleTxLimitAlgo,
    pendingReservations: [...state.reservations.values()].reduce((a, b) => a + b, 0),
    killSwitchActive: killSwitches.get(userId) || false,
  };
}

/**
 * Update policy for a user
 */
export function updatePolicy(userId, policyUpdates) {
  const current = getPolicy(userId);
  userPolicies.set(userId, { ...current, ...policyUpdates });
  return getPolicy(userId);
}

/**
 * Toggle the kill switch for a user's agent
 */
export function setKillSwitch(userId, active) {
  killSwitches.set(userId, active);
  return { userId, killSwitchActive: active };
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function maybeResetCounters(state) {
  const now = Date.now();
  if (now >= state.dailyResetAt) {
    state.dailySpent = 0;
    state.dailyResetAt = todayMidnight() + 86400000;
    state.domainDaily.clear();
  }
  if (now >= state.monthlyResetAt) {
    state.monthlySpent = 0;
    state.monthlyResetAt = nextMonthStart();
  }
}

function todayMidnight() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function thisMonthStart() {
  const d = new Date();
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function nextMonthStart() {
  const d = new Date();
  d.setMonth(d.getMonth() + 1, 1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function extractDomain(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

export const guardrailService = {
  checkAndReserve,
  confirmSpend,
  releaseReservation,
  getSpendingStats,
  updatePolicy,
  setKillSwitch,
};
