/**
 * Auth Middleware
 * Validates JWT tokens and attaches the decoded user to req.user.
 * Works with both Puter OAuth and our own JWT issuance.
 */

import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Missing or malformed Authorization header.',
    });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET);
    req.user = decoded; // { userId, username, rank, iat, exp }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'TOKEN_EXPIRED', message: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'INVALID_TOKEN', message: 'Token verification failed.' });
  }
}

/**
 * Optional: require a minimum rank level (e.g., 'S', 'A', 'B')
 * Usage: router.get('/admin', authMiddleware, requireRank('S'), handler)
 */
export function requireRank(minRank) {
  const rankOrder = { 'E': 0, 'D': 1, 'C': 2, 'B': 3, 'A': 4, 'S': 5 };
  return (req, res, next) => {
    if (rankOrder[req.user?.rank] < rankOrder[minRank]) {
      return res.status(403).json({
        error: 'FORBIDDEN',
        message: `Rank ${minRank} or higher required.`,
      });
    }
    next();
  };
}
