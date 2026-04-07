/**
 * x402 Protocol Service — Core BotLifeMatters Middleware
 *
 * This is the heart of Agent-X:
 *
 *   1. Agent calls a paid API → gets HTTP 402 Payment Required
 *   2. This service extracts payment details from the 402 response
 *   3. Checks spending guardrails (budget, per-tx limit, daily limit)
 *   4. Executes micro-payment via Algorand SDK
 *   5. Re-submits the original request with the Transaction ID as proof
 *   6. Returns the API's real response to the agent
 *
 * Ref: x402 Protocol (Algorand Docs / Coinbase Standard)
 */

import axios from 'axios';
import { algorandService } from './algorandService.js';
import { guardrailService } from './guardrailService.js';
import { auditService } from './auditService.js';
import { AppError } from '../middleware/errorHandler.js';
import { config } from '../config/env.js';

/**
 * Handle an AI agent's API call end-to-end.
 * If the target returns 402, the middleware intercepts and pays autonomously.
 *
 * @param {object} params
 * @param {string} params.userId          - Agent/user ID for guardrail checks
 * @param {string} params.targetUrl       - The paid API endpoint the agent wants to call
 * @param {string} params.method          - HTTP method (GET, POST, etc.)
 * @param {object} params.headers         - Headers to forward
 * @param {object} params.body            - Request body to forward
 * @param {object} params.agentContext    - Optional LangChain or agent metadata
 */
export async function handleAgentRequest({
  userId,
  targetUrl,
  method = 'GET',
  headers = {},
  body = null,
  agentContext = {},
}) {
  const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  await auditService.log({
    event: 'AGENT_REQUEST_START',
    requestId,
    userId,
    targetUrl,
    method,
  });

  // ── Step 1: Initial Request ──────────────────────────────────────────────────
  let firstResponse;
  try {
    firstResponse = await axios({
      method,
      url: targetUrl,
      headers: { ...headers, 'X-Agent-Request-ID': requestId },
      data: body,
      validateStatus: () => true, // Don't throw on 402
      timeout: config.X402_DEFAULT_TIMEOUT_MS,
    });
  } catch (err) {
    throw new AppError(`Failed to reach target API: ${err.message}`, 502, 'TARGET_API_UNREACHABLE');
  }

  // ── Step 2: Success? Return immediately ─────────────────────────────────────
  if (firstResponse.status !== 402) {
    await auditService.log({
      event: 'AGENT_REQUEST_COMPLETED',
      requestId,
      userId,
      statusCode: firstResponse.status,
      note: 'No payment required',
    });
    return {
      requestId,
      paymentRequired: false,
      statusCode: firstResponse.status,
      data: firstResponse.data,
    };
  }

  // ── Step 3: Parse 402 Payment Details ───────────────────────────────────────
  const paymentDetails = extract402PaymentDetails(firstResponse);
  await auditService.log({
    event: 'PAYMENT_REQUIRED_DETECTED',
    requestId,
    userId,
    paymentDetails,
  });

  // ── Step 4: Guardrail Check ──────────────────────────────────────────────────
  const guardrailResult = await guardrailService.checkAndReserve({
    userId,
    amountAlgo: paymentDetails.amountAlgo,
    requestId,
    targetUrl,
  });

  if (!guardrailResult.approved) {
    await auditService.log({
      event: 'PAYMENT_BLOCKED_BY_GUARDRAIL',
      requestId,
      userId,
      reason: guardrailResult.reason,
    });
    throw new AppError(
      `Payment blocked by spending guardrail: ${guardrailResult.reason}`,
      402,
      'GUARDRAIL_BLOCKED'
    );
  }

  // ── Step 5: Execute Micro-Payment ────────────────────────────────────────────
  let paymentResult;
  try {
    paymentResult = await algorandService.sendMicroPayment({
      recipientAddress: paymentDetails.recipientAddress,
      amountAlgo: paymentDetails.amountAlgo,
      note: `x402:${requestId}:${targetUrl.slice(0, 100)}`,
    });

    await auditService.log({
      event: 'PAYMENT_EXECUTED',
      requestId,
      userId,
      txId: paymentResult.txId,
      amountAlgo: paymentDetails.amountAlgo,
      recipient: paymentDetails.recipientAddress,
      explorerUrl: paymentResult.explorerUrl,
    });
  } catch (err) {
    // Release the guardrail reservation on payment failure
    await guardrailService.releaseReservation({ userId, requestId });
    throw err;
  }

  // ── Step 6: Re-submit with Transaction ID Proof ─────────────────────────────
  let paidResponse;
  for (let attempt = 1; attempt <= config.X402_MAX_RETRIES; attempt++) {
    try {
      paidResponse = await axios({
        method,
        url: targetUrl,
        headers: {
          ...headers,
          'X-Agent-Request-ID': requestId,
          'X-Payment-Transaction-ID': paymentResult.txId,
          'X-Payment-Amount': String(paymentDetails.amountAlgoRaw),
          'X-Payment-Currency': paymentDetails.currency || 'ALGO',
        },
        data: body,
        validateStatus: () => true,
        timeout: config.X402_DEFAULT_TIMEOUT_MS,
      });

      if (paidResponse.status !== 402) break;
    } catch (err) {
      if (attempt === config.X402_MAX_RETRIES) {
        throw new AppError(`Re-submission failed after ${attempt} attempts: ${err.message}`, 502, 'RESUBMIT_FAILED');
      }
    }
  }

  // ── Step 7: Confirm Spend & Log ─────────────────────────────────────────────
  await guardrailService.confirmSpend({ userId, requestId, amountAlgo: paymentDetails.amountAlgo });

  await auditService.log({
    event: 'AGENT_REQUEST_COMPLETED_WITH_PAYMENT',
    requestId,
    userId,
    txId: paymentResult.txId,
    statusCode: paidResponse.status,
    amountAlgo: paymentDetails.amountAlgo,
  });

  return {
    requestId,
    paymentRequired: true,
    payment: {
      txId: paymentResult.txId,
      amountAlgo: paymentDetails.amountAlgo,
      recipient: paymentDetails.recipientAddress,
      explorerUrl: paymentResult.explorerUrl,
      confirmedRound: paymentResult.confirmedRound,
    },
    statusCode: paidResponse.status,
    data: paidResponse.data,
  };
}

/**
 * Parse the x402 payment details from a 402 response.
 *
 * x402 standard response body format:
 * {
 *   "x402Version": 1,
 *   "accepts": [{
 *     "scheme": "exact",
 *     "network": "algorand-testnet",
 *     "maxAmountRequired": "1000",         // in microAlgo
 *     "resource": "<URL>",
 *     "description": "...",
 *     "mimeType": "application/json",
 *     "payTo": "<ALGO_ADDRESS>",
 *     "maxTimeoutSeconds": 300,
 *     "asset": "ALGO",
 *     "extra": {}
 *   }]
 * }
 */
function extract402PaymentDetails(response) {
  const body = response.data;

  // Try x402 standard body first
  if (body?.accepts?.length > 0) {
    const offer = body.accepts[0];
    const microAlgo = parseInt(offer.maxAmountRequired || offer.amount || '0', 10);
    return {
      recipientAddress: offer.payTo,
      amountAlgoRaw: microAlgo,
      amountAlgo: microAlgo / 1_000_000,
      currency: offer.asset || 'ALGO',
      network: offer.network || 'algorand-testnet',
      description: offer.description || '',
      resource: offer.resource || '',
      maxTimeoutSeconds: offer.maxTimeoutSeconds || 300,
    };
  }

  // Fallback: try common 402 header patterns
  const payTo = response.headers['x-payment-address'] || response.headers['x-pay-to'];
  const amount = response.headers['x-payment-amount'] || response.headers['x-price'];

  if (payTo && amount) {
    const amountAlgo = parseFloat(amount);
    return {
      recipientAddress: payTo,
      amountAlgoRaw: Math.round(amountAlgo * 1_000_000),
      amountAlgo,
      currency: response.headers['x-payment-currency'] || 'ALGO',
      network: 'algorand-testnet',
      description: response.headers['x-payment-description'] || '',
      resource: '',
      maxTimeoutSeconds: 300,
    };
  }

  throw new AppError(
    'Could not extract payment details from 402 response. Non-standard format.',
    422,
    'INVALID_402_FORMAT'
  );
}

export const x402Service = {
  handleAgentRequest,
};
