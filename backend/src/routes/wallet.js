/**
 * Wallet Routes — /api/wallet
 * Balance lookup, transaction history, address validation
 */

import { Router } from 'express';
import { algorandService } from '../services/algorandService.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

/** GET /api/wallet/balance/:address */
router.get('/balance/:address', async (req, res, next) => {
  try {
    const info = await algorandService.getAccountInfo(req.params.address);
    res.json(info);
  } catch (err) { next(err); }
});

/** GET /api/wallet/agent-address — returns agent's public address */
router.get('/agent-address', (req, res) => {
  const address = algorandService.getAgentAddress();
  if (!address) {
    return res.status(503).json({ error: 'AGENT_WALLET_NOT_CONFIGURED', message: 'Agent wallet mnemonic not set.' });
  }
  res.json({ address, network: process.env.ALGO_NETWORK || 'testnet' });
});

/** GET /api/wallet/history/:address */
router.get('/history/:address', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || '20'), 100);
    const txs = await algorandService.getTransactionHistory({
      address: req.params.address,
      limit,
      afterDate: req.query.after || null,
    });
    res.json({ transactions: txs, count: txs.length });
  } catch (err) { next(err); }
});

/** POST /api/wallet/verify-tx — verify a transaction proof */
router.post('/verify-tx', async (req, res, next) => {
  try {
    const { txId, expectedRecipient, expectedAmountAlgo } = req.body;
    if (!txId) throw new AppError('txId is required.', 400, 'MISSING_TX_ID');
    const result = await algorandService.verifyTransaction({ txId, expectedRecipient, expectedAmountAlgo });
    res.json(result);
  } catch (err) { next(err); }
});

export default router;
