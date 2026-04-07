/**
 * Guardrail Routes — /api/guardrails
 * View and update spending policy, kill switch control
 */

import { Router } from 'express';
import { guardrailService } from '../services/guardrailService.js';
import { auditService } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/** GET /api/guardrails/stats — current spending stats for the logged-in user */
router.get('/stats', (req, res) => {
  const stats = guardrailService.getSpendingStats(req.user.userId);
  res.json(stats);
});

/** GET /api/guardrails/policy — get current policy */
router.get('/policy', (req, res) => {
  // Re-use getSpendingStats which includes policy limits
  const stats = guardrailService.getSpendingStats(req.user.userId);
  res.json({
    dailyLimitAlgo: stats.dailyLimit,
    monthlyLimitAlgo: stats.monthlyLimit,
    singleTxLimitAlgo: stats.singleTxLimit,
    killSwitchActive: stats.killSwitchActive,
  });
});

/**
 * PATCH /api/guardrails/policy
 * Update spending limits for the logged-in user.
 * Body: { dailyLimitAlgo?, monthlyLimitAlgo?, singleTxLimitAlgo?, allowedDomains?, blockedDomains? }
 */
router.patch('/policy', async (req, res, next) => {
  try {
    const updates = {};
    const allowed = ['dailyLimitAlgo', 'monthlyLimitAlgo', 'singleTxLimitAlgo', 'allowedDomains', 'blockedDomains'];

    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }

    if (Object.keys(updates).length === 0) {
      throw new AppError('No valid policy fields provided.', 400, 'NO_UPDATES');
    }

    const updated = guardrailService.updatePolicy(req.user.userId, updates);

    await auditService.log({
      event: 'GUARDRAIL_POLICY_UPDATED',
      userId: req.user.userId,
      updates,
    });

    res.json({ message: 'Policy updated.', policy: updated });
  } catch (err) { next(err); }
});

/**
 * POST /api/guardrails/kill-switch
 * Body: { active: boolean }
 * Immediately halt or resume all agent payments.
 */
router.post('/kill-switch', async (req, res, next) => {
  try {
    const { active } = req.body;
    if (typeof active !== 'boolean') {
      throw new AppError('active (boolean) is required.', 400, 'MISSING_FIELD');
    }

    const result = guardrailService.setKillSwitch(req.user.userId, active);

    await auditService.log({
      event: active ? 'KILL_SWITCH_ACTIVATED' : 'KILL_SWITCH_DEACTIVATED',
      userId: req.user.userId,
    });

    res.json(result);
  } catch (err) { next(err); }
});

export default router;
