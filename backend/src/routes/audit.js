/**
 * Audit Routes — /api/audit
 * Query the transparent audit trail
 */

import { Router } from 'express';
import { auditService } from '../services/auditService.js';
import { getAuditBuffer } from '../middleware/auditLogger.js';

const router = Router();

/**
 * GET /api/audit/logs
 * Query: { event?, limit?, offset?, from?, to? }
 */
router.get('/logs', (req, res) => {
  const { event, limit, offset, from, to } = req.query;
  const result = auditService.query({
    userId: req.user.userId,  // Users only see their own logs
    event,
    limit: parseInt(limit || '50'),
    offset: parseInt(offset || '0'),
    fromDate: from,
    toDate: to,
  });
  res.json(result);
});

/**
 * GET /api/audit/payment/:txId
 * Full audit trail for a specific transaction
 */
router.get('/payment/:txId', (req, res) => {
  const trail = auditService.getPaymentTrail(req.params.txId);
  res.json({ txId: req.params.txId, trail });
});

/**
 * GET /api/audit/requests
 * Recent HTTP request log (from in-memory buffer)
 */
router.get('/requests', (req, res) => {
  const buffer = getAuditBuffer();
  const userLogs = buffer.filter(r => r.userId === req.user.userId);
  res.json({ count: userLogs.length, logs: userLogs.slice(-100) });
});

export default router;
