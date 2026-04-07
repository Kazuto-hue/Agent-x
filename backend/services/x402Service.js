/**
 * services/x402Service.js — x402 Payment Middleware
 *
 * This is the core of Agent-X / BotLifeMatters:
 * A programmable financial layer that intercepts HTTP 402 responses,
 * validates spending guardrails, and enables autonomous AI micro-payments
 * via the Algorand blockchain.
 *
 * Flow:
 *   1. AI agent makes a request to a paid API
 *   2. API returns HTTP 402 with payment details
 *   3. x402Service extracts payment info
 *   4. Checks spending guardrails (daily/monthly/per-request limits)
 *   5. Executes micro-payment via Algorand
 *   6. Resubmits the original request with Transaction ID as proof
 */

const fetch = require("node-fetch");
const config = require("../config");
const algorand = require("./algorandService");

/**
 * Parse the x402 Payment Required response body.
 * The x402 protocol returns payment details in the 402 response.
 *
 * @param {object} response402 — Parsed JSON body from a 402 response
 * @returns {{ amount: number, receiverAddress: string, currency: string, memo?: string }}
 */
function parsePaymentDetails(response402) {
  // Standard x402 payment details format
  const {
    payment,
    amount,
    receiver,
    currency = "ALGO",
    memo,
    expires_at,
  } = response402;

  const paymentObj = payment || {};

  const resolvedAmount =
    paymentObj.amount_algo ||
    paymentObj.amount ||
    amount ||
    null;

  const resolvedReceiver =
    paymentObj.receiver_address ||
    paymentObj.algorand_address ||
    receiver ||
    null;

  if (!resolvedAmount || !resolvedReceiver) {
    throw new Error("x402 response missing required payment fields (amount, receiver).");
  }

  return {
    amount: parseFloat(resolvedAmount),
    receiverAddress: resolvedReceiver,
    currency,
    memo: memo || paymentObj.memo || "x402 Payment",
    expiresAt: expires_at ? new Date(expires_at) : null,
  };
}

/**
 * Check if a payment is within the user's spending guardrails.
 *
 * @param {object} db — PostgreSQL pool
 * @param {string} userId
 * @param {number} amountAlgo
 * @returns {{ allowed: boolean, reason?: string }}
 */
async function checkGuardrails(db, userId, amountAlgo) {
  const policyResult = await db.query(
    `SELECT daily_limit_algo, monthly_limit_algo, per_request_limit_algo, is_active
     FROM spending_policies WHERE user_id = $1`,
    [userId]
  );

  if (!policyResult.rows.length) {
    return { allowed: false, reason: "No spending policy found. Create one first." };
  }

  const policy = policyResult.rows[0];

  if (!policy.is_active) {
    return { allowed: false, reason: "Spending policy is disabled." };
  }

  // Per-request limit
  if (amountAlgo > parseFloat(policy.per_request_limit_algo)) {
    return {
      allowed: false,
      reason: `Payment of ${amountAlgo} ALGO exceeds per-request limit of ${policy.per_request_limit_algo} ALGO.`,
    };
  }

  // Daily spend
  const dailyResult = await db.query(
    `SELECT COALESCE(SUM(amount_algo), 0) AS total
     FROM payment_transactions
     WHERE user_id = $1
       AND status = 'confirmed'
       AND created_at >= NOW() - INTERVAL '24 hours'`,
    [userId]
  );
  const dailySpent = parseFloat(dailyResult.rows[0].total);
  if (dailySpent + amountAlgo > parseFloat(policy.daily_limit_algo)) {
    return {
      allowed: false,
      reason: `Daily limit exceeded. Spent: ${dailySpent.toFixed(4)} / ${policy.daily_limit_algo} ALGO.`,
    };
  }

  // Monthly spend
  const monthlyResult = await db.query(
    `SELECT COALESCE(SUM(amount_algo), 0) AS total
     FROM payment_transactions
     WHERE user_id = $1
       AND status = 'confirmed'
       AND created_at >= DATE_TRUNC('month', NOW())`,
    [userId]
  );
  const monthlySpent = parseFloat(monthlyResult.rows[0].total);
  if (monthlySpent + amountAlgo > parseFloat(policy.monthly_limit_algo)) {
    return {
      allowed: false,
      reason: `Monthly limit exceeded. Spent: ${monthlySpent.toFixed(4)} / ${policy.monthly_limit_algo} ALGO.`,
    };
  }

  return { allowed: true };
}

/**
 * Create a pending transaction record in the DB.
 */
async function createTransactionRecord(db, userId, walletId, targetUrl, paymentDetails) {
  const { amount, receiverAddress, memo } = paymentDetails;
  const microAlgo = Math.round(amount * 1_000_000);

  const result = await db.query(
    `INSERT INTO payment_transactions
       (user_id, wallet_id, target_url, amount_algo, amount_microalgo, status, payment_details)
     VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING id`,
    [
      userId,
      walletId || null,
      targetUrl,
      amount,
      microAlgo,
      JSON.stringify({ receiverAddress, memo }),
    ]
  );
  return result.rows[0].id;
}

/**
 * Update a transaction record after blockchain confirmation.
 */
async function confirmTransaction(db, txnRecordId, algoTxnId) {
  await db.query(
    `UPDATE payment_transactions
     SET txn_id = $1, status = 'confirmed', confirmed_at = NOW()
     WHERE id = $2`,
    [algoTxnId, txnRecordId]
  );
}

/**
 * Mark a transaction as failed.
 */
async function failTransaction(db, txnRecordId, reason) {
  await db.query(
    `UPDATE payment_transactions
     SET status = 'failed', rejection_reason = $1
     WHERE id = $2`,
    [reason, txnRecordId]
  );
}

/**
 * Resubmit the original request to the target API,
 * this time including the Algorand Transaction ID as proof of payment.
 *
 * @param {string} targetUrl
 * @param {object} originalRequest — { method, headers, body }
 * @param {string} txnId — Algorand transaction ID
 */
async function resubmitWithProof(targetUrl, originalRequest, txnId) {
  const { method = "GET", headers = {}, body } = originalRequest;

  const response = await fetch(targetUrl, {
    method,
    headers: {
      ...headers,
      "X-Payment": txnId,                    // x402 standard header
      "X-Algorand-Txn": txnId,               // Algorand-specific proof
      "X-Payment-Protocol": "x402-algorand",
    },
    body: body ? JSON.stringify(body) : undefined,
    timeout: 30_000,
  });

  const contentType = response.headers.get("content-type") || "";
  const responseData = contentType.includes("json")
    ? await response.json()
    : await response.text();

  return {
    status: response.status,
    ok: response.ok,
    data: responseData,
    headers: Object.fromEntries(response.headers.entries()),
  };
}

module.exports = {
  parsePaymentDetails,
  checkGuardrails,
  createTransactionRecord,
  confirmTransaction,
  failTransaction,
  resubmitWithProof,
};
