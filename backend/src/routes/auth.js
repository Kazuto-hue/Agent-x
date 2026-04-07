/**
 * Auth Routes — /api/auth
 *
 * Handles:
 *  POST /api/auth/puter       — Exchange Puter session token for our JWT
 *  POST /api/auth/refresh     — Refresh an expired JWT
 *  POST /api/auth/logout      — Invalidate refresh token
 *  GET  /api/auth/me          — Return current user info
 */

import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { authMiddleware } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

const router = Router();

// In-memory refresh token store (replace with Redis/DB in production)
const refreshTokenStore = new Map(); // token -> userId

/**
 * POST /api/auth/puter
 * Body: { puterToken: string, username: string, puterUserId: string }
 *
 * The frontend (login.html) calls puter.auth.signIn(), gets a session,
 * then exchanges it here for a signed JWT we control.
 */
router.post('/puter', async (req, res, next) => {
  try {
    const { puterToken, username, puterUserId } = req.body;

    if (!puterToken || !username || !puterUserId) {
      throw new AppError('puterToken, username, and puterUserId are required.', 400, 'MISSING_FIELDS');
    }

    // In production: validate puterToken against Puter's introspection endpoint
    // For now we trust it after frontend validation and issue our own JWT.
    const userId = `puter_${puterUserId}`;
    const rank = determineRank(username); // Could be fetched from DB

    const accessToken = jwt.sign(
      { userId, username, rank, provider: 'puter' },
      config.JWT_SECRET,
      { expiresIn: config.JWT_EXPIRY }
    );

    const refreshToken = jwt.sign(
      { userId, type: 'refresh' },
      config.JWT_SECRET,
      { expiresIn: config.REFRESH_TOKEN_EXPIRY }
    );

    refreshTokenStore.set(refreshToken, userId);

    res.json({
      accessToken,
      refreshToken,
      user: { userId, username, rank },
      expiresIn: config.JWT_EXPIRY,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/algorand
 * Body: { address: string, username: string }
 */
router.post('/algorand', async (req, res, next) => {
  try {
    const { address, username } = req.body;

    if (!address) {
      throw new AppError('Algorand address is required.', 400, 'MISSING_ADDRESS');
    }

    // Basic validation for Algorand address format (58 chars, uppercase/numbers)
    if (!/^[A-Z2-7]{58}$/.test(address)) {
      throw new AppError('Invalid Algorand address format.', 400, 'INVALID_ADDRESS');
    }

    const userId = `algo_${address}`;
    const displayUsername = username || `Sovereign_${address.substring(0, 4)}`;
    const rank = determineRank(displayUsername);

    const accessToken = jwt.sign(
      { userId, username: displayUsername, rank, provider: 'algorand' },
      config.JWT_SECRET,
      { expiresIn: config.JWT_EXPIRY }
    );

    const refreshToken = jwt.sign(
      { userId, type: 'refresh' },
      config.JWT_SECRET,
      { expiresIn: config.REFRESH_TOKEN_EXPIRY }
    );

    refreshTokenStore.set(refreshToken, userId);

    res.json({
      accessToken,
      refreshToken,
      user: { userId, username: displayUsername, rank, address },
      expiresIn: config.JWT_EXPIRY,
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/refresh
 * Body: { refreshToken: string }
 */
router.post('/refresh', (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) throw new AppError('refreshToken is required.', 400, 'MISSING_TOKEN');

    const stored = refreshTokenStore.get(refreshToken);
    if (!stored) throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, config.JWT_SECRET);
    } catch {
      refreshTokenStore.delete(refreshToken);
      throw new AppError('Refresh token verification failed.', 401, 'INVALID_REFRESH_TOKEN');
    }

    const newAccessToken = jwt.sign(
      { userId: decoded.userId, type: 'access' },
      config.JWT_SECRET,
      { expiresIn: config.JWT_EXPIRY }
    );

    res.json({ accessToken: newAccessToken });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 * Body: { refreshToken: string }
 */
router.post('/logout', authMiddleware, (req, res) => {
  const { refreshToken } = req.body;
  if (refreshToken) refreshTokenStore.delete(refreshToken);
  res.json({ message: 'Logged out successfully.' });
});

/**
 * GET /api/auth/me
 */
router.get('/me', authMiddleware, (req, res) => {
  res.json({
    userId: req.user.userId,
    username: req.user.username,
    rank: req.user.rank,
    tokenIssuedAt: new Date(req.user.iat * 1000).toISOString(),
    tokenExpiresAt: new Date(req.user.exp * 1000).toISOString(),
  });
});

// ── Helpers ────────────────────────────────────────────────────────────────────

function determineRank(username) {
  // In production, query DB for user's rank
  // For now return S-Rank as default (matches UI theme)
  return 'S';
}

export default router;
