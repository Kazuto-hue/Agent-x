/**
 * routes/wallet.js — Algorand Wallet Routes
 *
 * POST /api/wallet/connect         — Register a wallet address
 * GET  /api/wallet                 — List connected wallets
 * GET  /api/wallet/:address/balance — Fetch live balance from Algorand
 * GET  /api/wallet/:address/txns   — Recent transactions from indexer
 * DELETE /api/wallet/:id           — Disconnect a wallet
 */

const express = require("express");
const { body, validationResult } = require("express-validator");
const algorand = require("../services/algorandService");
const { createError } = require("../middleware/errorHandler");

const router = express.Router();

// ─── POST /connect ────────────────────────────────────────────────────────────
router.post(
  "/connect",
  [
    body("address")
      .trim()
      .notEmpty()
      .withMessage("Algorand address is required."),
    body("label").optional().trim().isLength({ max: 128 }),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { address, label } = req.body;
      const db = req.app.locals.db;

      if (!algorand.isValidAddress(address)) {
        return res.status(400).json({ error: "Invalid Algorand address format." });
      }

      // Check if already connected by this user
      const existing = await db.query(
        `SELECT id FROM wallets WHERE user_id = $1 AND address = $2`,
        [req.user.id, address]
      );
      if (existing.rows.length) {
        return res.status(409).json({ error: "Wallet already connected." });
      }

      // Fetch initial balance
      const balanceData = await algorand.getAccountBalance(address);

      const result = await db.query(
        `INSERT INTO wallets (user_id, address, label, network)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [req.user.id, address, label || "Primary Wallet", "testnet"]
      );

      // Upsert spending policy to link wallet
      await db.query(
        `UPDATE spending_policies SET wallet_id = $1 WHERE user_id = $2 AND wallet_id IS NULL`,
        [result.rows[0].id, req.user.id]
      );

      // Log
      await db.query(
        `INSERT INTO system_logs (user_id, event_type, message, metadata)
         VALUES ($1, 'wallet', 'Wallet connected', $2)`,
        [req.user.id, JSON.stringify({ address })]
      );

      res.status(201).json({
        message: "Wallet connected successfully.",
        wallet: result.rows[0],
        balance: balanceData,
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET / — List wallets ─────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `SELECT id, address, label, network, is_active, connected_at
       FROM wallets WHERE user_id = $1 AND is_active = TRUE ORDER BY connected_at DESC`,
      [req.user.id]
    );
    res.json({ wallets: result.rows });
  } catch (err) {
    next(err);
  }
});

// ─── GET /:address/balance — Live balance from Algorand ──────────────────────
router.get("/:address/balance", async (req, res, next) => {
  try {
    const { address } = req.params;

    if (!algorand.isValidAddress(address)) {
      return res.status(400).json({ error: "Invalid Algorand address." });
    }

    // Verify address belongs to this user
    const db = req.app.locals.db;
    const owned = await db.query(
      `SELECT id FROM wallets WHERE user_id = $1 AND address = $2 AND is_active = TRUE`,
      [req.user.id, address]
    );
    if (!owned.rows.length) {
      return res.status(403).json({ error: "Wallet not connected to your account." });
    }

    // Try Redis cache first (10s TTL)
    const redis = req.app.locals.redis;
    const cacheKey = `balance:${address}`;
    const cached = await redis.get(cacheKey).catch(() => null);

    if (cached) {
      return res.json({ ...JSON.parse(cached), cached: true });
    }

    const balance = await algorand.getAccountBalance(address);
    await redis.setEx(cacheKey, 10, JSON.stringify(balance)).catch(() => {});

    res.json({ ...balance, cached: false, address });
  } catch (err) {
    next(err);
  }
});

// ─── GET /:address/txns — Recent transactions ────────────────────────────────
router.get("/:address/txns", async (req, res, next) => {
  try {
    const { address } = req.params;
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);

    if (!algorand.isValidAddress(address)) {
      return res.status(400).json({ error: "Invalid Algorand address." });
    }

    const db = req.app.locals.db;
    const owned = await db.query(
      `SELECT id FROM wallets WHERE user_id = $1 AND address = $2`,
      [req.user.id, address]
    );
    if (!owned.rows.length) {
      return res.status(403).json({ error: "Wallet not connected to your account." });
    }

    const txns = await algorand.getRecentTransactions(address, limit);
    res.json({ transactions: txns });
  } catch (err) {
    next(err);
  }
});

// ─── DELETE /:id — Disconnect wallet ─────────────────────────────────────────
router.delete("/:id", async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `UPDATE wallets SET is_active = FALSE WHERE id = $1 AND user_id = $2 RETURNING address`,
      [req.params.id, req.user.id]
    );
    if (!result.rows.length) {
      return next(createError("Wallet not found.", 404));
    }
    res.json({ message: "Wallet disconnected.", address: result.rows[0].address });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
