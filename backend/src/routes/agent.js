/**
 * Agent Routes — /api/agent
 *
 * The main entry point for LangChain agents or any AI agent to call paid APIs
 * through the BotLifeMatters x402 middleware.
 *
 *  POST /api/agent/request     — Proxy an agent request (handles 402 automatically)
 *  GET  /api/agent/status      — Agent system status
 */

import { Router } from 'express';
import { x402Service } from '../services/x402Service.js';
import { guardrailService } from '../services/guardrailService.js';
import rateLimit from 'express-rate-limit';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// Tighter rate limit for agent requests (prevent runaway agents)
const agentLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests/min per IP
  message: { error: 'AGENT_RATE_LIMIT', message: 'Agent request rate limit exceeded.' },
});

/**
 * POST /api/agent/request
 *
 * Body:
 * {
 *   "targetUrl": "https://some-paid-api.example/data",
 *   "method": "GET",
 *   "headers": { "Accept": "application/json" },
 *   "body": null,
 *   "agentContext": {
 *     "agentId": "langchain-agent-001",
 *     "taskId": "task_abc123",
 *     "model": "gpt-4"
 *   }
 * }
 *
 * Response:
 * {
 *   "requestId": "req_...",
 *   "paymentRequired": true,
 *   "payment": { "txId": "...", "amountAlgo": 0.001, "explorerUrl": "..." },
 *   "statusCode": 200,
 *   "data": { ...api response... }
 * }
 */
router.post('/request', agentLimiter, async (req, res, next) => {
  try {
    const { targetUrl, method, headers, body, agentContext } = req.body;

    if (!targetUrl) {
      throw new AppError('targetUrl is required.', 400, 'MISSING_TARGET_URL');
    }

    // Validate URL format
    try { new URL(targetUrl); } catch {
      throw new AppError('Invalid targetUrl format.', 400, 'INVALID_URL');
    }

    const result = await x402Service.handleAgentRequest({
      userId: req.user.userId,
      targetUrl,
      method: method || 'GET',
      headers: sanitizeHeaders(headers || {}),
      body: body || null,
      agentContext: agentContext || {},
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/agent/status
 * Returns current spending stats and agent health for the dashboard
 */
router.get('/status', (req, res) => {
  const stats = guardrailService.getSpendingStats(req.user.userId);
  res.json({
    agentId: req.user.userId,
    rank: req.user.rank,
    status: stats.killSwitchActive ? 'SUSPENDED' : 'ACTIVE',
    spending: stats,
    system: {
      network: process.env.ALGO_NETWORK || 'testnet',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  });
});

// ── Helpers ───────────────────────────────────────────────────────────────────

// Strip sensitive headers before forwarding to target APIs
const FORBIDDEN_HEADERS = ['authorization', 'cookie', 'x-api-key-internal', 'host'];

function sanitizeHeaders(headers) {
  const clean = {};
  for (const [k, v] of Object.entries(headers)) {
    if (!FORBIDDEN_HEADERS.includes(k.toLowerCase())) {
      clean[k] = v;
    }
  }
  return clean;
}

export default router;
