/**
 * Algorand Wallet Service
 *
 * Core blockchain layer for the BotLifeMatters middleware:
 * - Fetch account balance
 * - Send micro-payments (ALGO)
 * - Verify transactions on-chain
 * - Generate agent wallet keypairs
 *
 * Uses AlgoNode public API (no API key needed for TestNet)
 */

import algosdk from 'algosdk';
import { config } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

// ── Clients ───────────────────────────────────────────────────────────────────

const algodClient = new algosdk.Algodv2(
  '',
  config.ALGO_NODE_URL,
  ''
);

const indexerClient = new algosdk.Indexer(
  '',
  config.ALGO_INDEXER_URL,
  ''
);

// ── Agent Wallet ──────────────────────────────────────────────────────────────

let agentAccount = null;

function getAgentAccount() {
  if (agentAccount) return agentAccount;
  if (!config.ALGO_AGENT_MNEMONIC) {
    throw new AppError(
      'ALGO_AGENT_MNEMONIC not set. Cannot sign transactions.',
      500,
      'AGENT_WALLET_NOT_CONFIGURED'
    );
  }
  agentAccount = algosdk.mnemonicToSecretKey(config.ALGO_AGENT_MNEMONIC);
  return agentAccount;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Get account balance and info for any Algorand address
 * Used by the Financial Nexus (finance.html) balance display
 */
export async function getAccountInfo(address) {
  if (!algosdk.isValidAddress(address)) {
    throw new AppError('Invalid Algorand address.', 400, 'INVALID_ADDRESS');
  }

  try {
    const info = await algodClient.accountInformation(address).do();
    return {
      address,
      balanceMicroAlgo: info.amount,
      balanceAlgo: info.amount / 1_000_000,
      minBalanceMicroAlgo: info['min-balance'],
      status: info.status,
      totalAppsOptedIn: info['total-apps-opted-in'] || 0,
      totalAssetsOptedIn: info['total-assets-opted-in'] || 0,
    };
  } catch (err) {
    if (err.message?.includes('no account found')) {
      // Account hasn't received funds yet — valid address, zero balance
      return { address, balanceMicroAlgo: 0, balanceAlgo: 0, status: 'Offline', minBalanceMicroAlgo: 0 };
    }
    throw new AppError(`Failed to fetch account info: ${err.message}`, 502, 'ALGORAND_API_ERROR');
  }
}

/**
 * Get agent wallet public address (never expose private key)
 */
export function getAgentAddress() {
  try {
    return getAgentAccount().addr;
  } catch {
    return null;
  }
}

/**
 * Send a micro-payment from the agent wallet to a payee address.
 * Called after detecting HTTP 402 and extracting payment details.
 *
 * @param {string} recipientAddress - API provider's Algorand address
 * @param {number} amountAlgo       - Amount to send in ALGO
 * @param {string} note             - Transaction note (e.g., API request ID)
 * @returns {string} txId           - Confirmed transaction ID
 */
export async function sendMicroPayment({ recipientAddress, amountAlgo, note = '' }) {
  if (!algosdk.isValidAddress(recipientAddress)) {
    throw new AppError('Invalid recipient address.', 400, 'INVALID_RECIPIENT');
  }
  if (amountAlgo <= 0) {
    throw new AppError('Payment amount must be positive.', 400, 'INVALID_AMOUNT');
  }

  const sender = getAgentAccount();
  const amountMicroAlgo = Math.round(amountAlgo * 1_000_000);

  try {
    // Fetch suggested transaction params (fee, round info)
    const params = await algodClient.getTransactionParams().do();

    // Build payment transaction
    const txn = algosdk.makePaymentTxnWithSuggestedParamsFromObject({
      sender: sender.addr,
      receiver: recipientAddress,
      amount: amountMicroAlgo,
      note: new TextEncoder().encode(note.slice(0, 1000)), // Max 1KB note
      suggestedParams: params,
    });

    // Sign with agent's private key
    const signedTxn = txn.signTxn(sender.sk);

    // Submit to Algorand
    const { txid } = await algodClient.sendRawTransaction(signedTxn).do();

    // Wait for confirmation (up to 5 rounds ~25 seconds)
    const confirmedTxn = await algosdk.waitForConfirmation(algodClient, txid, 5);

    return {
      txId: txid,
      confirmedRound: confirmedTxn['confirmed-round'],
      amountAlgo,
      amountMicroAlgo,
      sender: sender.addr,
      recipient: recipientAddress,
      explorerUrl: buildExplorerUrl(txid),
    };
  } catch (err) {
    throw new AppError(`Payment failed: ${err.message}`, 502, 'PAYMENT_FAILED');
  }
}

/**
 * Verify that a transaction ID exists on-chain and matches expected params.
 * Used to validate payment proofs before re-submitting an API request.
 */
export async function verifyTransaction({ txId, expectedRecipient, expectedAmountAlgo }) {
  try {
    const txInfo = await indexerClient.lookupTransactionByID(txId).do();
    const tx = txInfo.transaction;

    const isPayment = tx['tx-type'] === 'pay';
    const recipientMatch = tx['payment-transaction']?.receiver === expectedRecipient;
    const amountMicroAlgo = tx['payment-transaction']?.amount || 0;
    const amountMatch = Math.abs(amountMicroAlgo / 1_000_000 - expectedAmountAlgo) < 0.001;

    return {
      valid: isPayment && recipientMatch && amountMatch,
      txId,
      confirmedRound: tx['confirmed-round'],
      sender: tx.sender,
      recipient: tx['payment-transaction']?.receiver,
      amountAlgo: amountMicroAlgo / 1_000_000,
      note: tx.note ? new TextDecoder().decode(Buffer.from(tx.note, 'base64')) : '',
    };
  } catch (err) {
    throw new AppError(`Transaction verification failed: ${err.message}`, 502, 'VERIFICATION_FAILED');
  }
}

/**
 * Get recent transactions for an address (used in the History view)
 */
export async function getTransactionHistory({ address, limit = 20, afterDate = null }) {
  if (!algosdk.isValidAddress(address)) {
    throw new AppError('Invalid Algorand address.', 400, 'INVALID_ADDRESS');
  }

  try {
    let query = indexerClient.lookupAccountTransactions(address).limit(limit);
    if (afterDate) query = query.afterTime(afterDate);

    const { transactions } = await query.do();

    return transactions.map(tx => ({
      txId: tx.id,
      type: tx['tx-type'],
      sender: tx.sender,
      recipient: tx['payment-transaction']?.receiver || null,
      amountAlgo: (tx['payment-transaction']?.amount || 0) / 1_000_000,
      fee: tx.fee / 1_000_000,
      confirmedRound: tx['confirmed-round'],
      timestamp: new Date(tx['round-time'] * 1000).toISOString(),
      note: tx.note ? new TextDecoder().decode(Buffer.from(tx.note, 'base64')) : '',
      explorerUrl: buildExplorerUrl(tx.id),
    }));
  } catch (err) {
    throw new AppError(`Failed to fetch transactions: ${err.message}`, 502, 'ALGORAND_API_ERROR');
  }
}

// ── Utility ───────────────────────────────────────────────────────────────────

function buildExplorerUrl(txId) {
  const net = config.ALGO_NETWORK === 'mainnet' ? '' : 'testnet.';
  return `https://${net}algoexplorer.io/tx/${txId}`;
}

export const algorandService = {
  getAccountInfo,
  getAgentAddress,
  sendMicroPayment,
  verifyTransaction,
  getTransactionHistory,
};
