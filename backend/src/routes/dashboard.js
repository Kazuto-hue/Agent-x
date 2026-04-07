/**
 * Dashboard Routes — /api/dashboard
 *
 * Aggregated data endpoints powering:
 *   - dashboard.html  (Profile, Attributes, Skills, EXP)
 *   - finance.html    (Treasury, Spending Limits, Active Quests, Diagnostics)
 */

import { Router } from 'express';
import { algorandService } from '../services/algorandService.js';
import { guardrailService } from '../services/guardrailService.js';
import { auditService } from '../services/auditService.js';

const router = Router();

/**
 * GET /api/dashboard/profile
 * Returns agent profile data for the main dashboard card.
 */
router.get('/profile', (req, res) => {
  res.json({
    userId: req.user.userId,
    username: req.user.username || 'Statue of God',
    rank: req.user.rank || 'S',
    title: 'Creator of Architect',
    level: 120,
    attributes: {
      strength: 250,
      agility: 310,
      intelligence: 180,
      sense: 220,
      stamina: 200,
    },
    points: {
      mana: 'INFINITE',
      fatigue: 'ZERO',
    },
    exp: {
      current: 9850000,
      max: 10000000,
      percentToNext: 98.5,
    },
    skills: [
      {
        id: 'ashborn',
        name: 'ASHBORN',
        type: 'active',
        description: 'Swap location with a designated shadow soldier. No distance limit. Cooldown: 2 hours.',
      },
      {
        id: 'igris',
        name: 'IGRIS',
        type: 'active',
        description: 'Control physical objects through mana. An advanced form of psychokinesis.',
      },
      {
        id: 'thomas',
        name: 'THOMAS',
        type: 'active',
        description: 'Boosts the stats of shadow soldiers by 50% within a specific area of influence.',
      },
      {
        id: 'black-heart',
        name: 'The Heart of the Black Heart',
        type: 'passive',
        description: 'Grants infinite stamina and massive mana regeneration.',
      },
    ],
  });
});

/**
 * GET /api/dashboard/finance
 * Returns all data needed for finance.html in one call.
 * Optionally pass ?address=ALGO_ADDRESS to fetch live balance.
 */
router.get('/finance', async (req, res, next) => {
  try {
    const { address } = req.query;
    const spending = guardrailService.getSpendingStats(req.user.userId);

    // Live balance (only if address provided)
    let walletData = null;
    if (address) {
      walletData = await algorandService.getAccountInfo(address).catch(() => null);
    }

    // Recent payment audit events
    const recentPayments = auditService.query({
      userId: req.user.userId,
      event: 'PAYMENT_EXECUTED',
      limit: 10,
    });

    res.json({
      systemHealth: {
        uptime: formatUptime(process.uptime()),
        uptimePct: '99.9%',
        networkLoad: '14%',
        latency: '12ms',
      },
      spending: {
        currentSpent: spending.dailySpent,
        dailyLimit: spending.dailyLimit,
        remainingAlgo: spending.dailyRemaining,
        usedPct: spending.dailyUsedPct,
        dailyBurn: spending.dailySpent,
        gasReserved: 12.0,
        projectedDays: spending.dailySpent > 0
          ? Math.floor(spending.monthlyLimit / spending.dailySpent)
          : null,
        killSwitchActive: spending.killSwitchActive,
      },
      wallet: walletData,
      agentQuests: buildActiveQuests(req.user.userId),
      diagnostics: buildDiagnostics(req.user.userId),
      recentPayments: recentPayments.records,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/dashboard/overview
 * Lightweight summary for the topbar / status indicators
 */
router.get('/overview', (req, res) => {
  const spending = guardrailService.getSpendingStats(req.user.userId);
  res.json({
    agentStatus: spending.killSwitchActive ? 'SUSPENDED' : 'ACTIVE',
    dailySpent: spending.dailySpent,
    dailyLimit: spending.dailyLimit,
    killSwitchActive: spending.killSwitchActive,
    uptime: formatUptime(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// ── Helpers ────────────────────────────────────────────────────────────────────

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

function buildActiveQuests(userId) {
  // In production these would come from a tasks/jobs DB table
  return [
    {
      id: 'quest_arb',
      name: 'Arbitrage Bot Running',
      description: 'Scanning DEX pools for price discrepancy protocols.',
      status: 'EXECUTING',
      color: 'cyan',
      metric: { label: 'Profit/Hr', value: '+4.2 ALGO' },
    },
    {
      id: 'quest_liq',
      name: 'Liquidity Provision',
      description: 'Deepening pools on SovereignSwap v2 Pair.',
      status: 'PROVIDING',
      color: 'purple',
      metric: { label: 'APY Rate', value: '22.4%' },
    },
    {
      id: 'quest_gov',
      name: 'Governance Vote Execution',
      description: 'Automated proposal analysis and signature.',
      status: 'SCHEDULED',
      color: 'pink',
      metric: { label: 'Votes Pending', value: '02 Events' },
    },
  ];
}

function buildDiagnostics(userId) {
  return [
    { label: 'Neural Link', status: 'STABLE', value: 88, color: 'cyan' },
    { label: 'Network Load', status: 'MINIMAL', value: 14, color: 'purple' },
    { label: 'Sync Integrity', status: 'SYNCED', value: 100, color: 'pink' },
    { label: 'Auth Signature', status: 'VALID', value: 100, color: 'cyan' },
  ];
}

export default router;
