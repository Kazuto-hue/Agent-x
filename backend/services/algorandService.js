/**
 * services/algorandService.js — Algorand SDK Service
 *
 * Wraps algosdk to:
 * - Validate addresses
 * - Fetch account balances via AlgoNode
 * - Submit transactions (for x402 micro-payments)
 * - Fetch transaction details
 */

const algosdk = require("algosdk");
const config = require("../config");

// ─── Create Algod client ──────────────────────────────────────────────────────
const algodClient = new algosdk.Algodv2("", config.ALGORAND_NODE_URL, "");
const indexerClient = new algosdk.Indexer("", config.ALGORAND_INDEXER_URL, "");

/**
 * Validate an Algorand address format.
 * @param {string} address
 * @returns {boolean}
 */
function isValidAddress(address) {
  return algosdk.isValidAddress(address);
}

/**
 * Fetch account balance in ALGO.
 * @param {string} address
 * @returns {{ algo: number, microAlgo: number, exists: boolean }}
 */
async function getAccountBalance(address) {
  try {
    const accountInfo = await algodClient.accountInformation(address).do();
    const microAlgo = Number(accountInfo.amount);
    return {
      microAlgo,
      algo: microAlgo / 1_000_000,
      exists: true,
      minBalance: Number(accountInfo["min-balance"]) / 1_000_000,
    };
  } catch (err) {
    if (err.message?.includes("no accounts found") || err.status === 404) {
      return { microAlgo: 0, algo: 0, exists: false, minBalance: 0 };
    }
    throw err;
  }
}

/**
 * Fetch recent transactions for an address (via Indexer).
 * @param {string} address
 * @param {number} limit
 * @returns {Array}
 */
async function getRecentTransactions(address, limit = 10) {
  try {
    const result = await indexerClient
      .searchForTransactions()
      .address(address)
      .limit(limit)
      .do();
    return result.transactions.map((txn) => ({
      id: txn.id,
      type: txn["tx-type"],
      amount: txn["payment-transaction"]?.amount
        ? txn["payment-transaction"].amount / 1_000_000
        : 0,
      sender: txn.sender,
      receiver: txn["payment-transaction"]?.receiver || null,
      confirmedRound: txn["confirmed-round"],
      timestamp: txn["round-time"]
        ? new Date(txn["round-time"] * 1000).toISOString()
        : null,
    }));
  } catch (err) {
    console.error("Indexer error:", err.message);
    return [];
  }
}

/**
 * Submit a signed transaction to the network.
 * NOTE: Transaction signing MUST happen client-side or via a secure key vault.
 *       This function accepts an already-signed transaction blob.
 * @param {Uint8Array} signedTxnBlob — Signed transaction bytes
 * @returns {{ txId: string }}
 */
async function submitTransaction(signedTxnBlob) {
  const result = await algodClient.sendRawTransaction(signedTxnBlob).do();
  return { txId: result.txid };
}

/**
 * Wait for transaction confirmation.
 * @param {string} txId
 * @param {number} maxRounds
 */
async function waitForConfirmation(txId, maxRounds = 10) {
  const confirmedTxn = await algosdk.waitForConfirmation(algodClient, txId, maxRounds);
  return {
    confirmed: true,
    round: confirmedTxn["confirmed-round"],
    txId,
  };
}

/**
 * Suggest transaction parameters (fee, round).
 * Used by clients to build payment transactions.
 */
async function suggestParams() {
  return await algodClient.getTransactionParams().do();
}

/**
 * Get the current node status.
 */
async function getNodeStatus() {
  return await algodClient.status().do();
}

module.exports = {
  isValidAddress,
  getAccountBalance,
  getRecentTransactions,
  submitTransaction,
  waitForConfirmation,
  suggestParams,
  getNodeStatus,
};
