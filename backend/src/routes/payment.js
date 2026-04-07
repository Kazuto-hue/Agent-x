/**
 * Payment Routes — /api/payment
 * Manual payment controls and transaction status
 */

import { Router } from 'express';
import { algorandService } from '../services/algorandService.js';
import { auditService } from '../services/auditService.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/**
 * POST /api/payment/send
 * Manually trigger a payment (for admin/testing). Requires S-Rank.
 * Body: { recipientAddress, amountAlgo, note }
 */
router.post('/send', async (req, res, next) => {
  try {
    const { recipientAddress, amountAlgo, note } = req.body;
    if (!recipientAddress || !amountAlgo) {
      throw new AppError('recipientAddress and amountAlgo are required.', 400, 'MISSING_FIELDS');
    }
    if (amountAlgo > 10) {
      throw new AppError('Manual payments capped at 10 ALGO via API.', 400, 'AMOUNT_TOO_HIGH');
    }

    const result = await algorandService.sendMicroPayment({
      recipientAddress,
      amountAlgo: parseFloat(amountAlgo),
      note: note || `manual:${req.user.userId}`,
    });

    await auditService.log({
      event: 'MANUAL_PAYMENT_SENT',
      userId: req.user.userId,
      txId: result.txId,
      amountAlgo,
      recipient: recipientAddress,
    });

    res.json(result);
  } catch (err) { next(err); }
});

/**
 * GET /api/payment/status/:txId
 * Check the status and proof of a specific transaction
 */
router.get('/status/:txId', async (req, res, next) => {
  try {
    const trail = auditService.getPaymentTrail(req.params.txId);
    const verification = await algorandService.verifyTransaction({ txId: req.params.txId }).catch(() => null);
    res.json({ txId: req.params.txId, verification, auditTrail: trail });
  } catch (err) { next(err); }
});

export default router;
