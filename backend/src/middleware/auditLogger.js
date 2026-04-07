/**
 * Audit Logger Middleware
 * Maintains a transparent, tamper-evident audit trail for every
 * API call — a core requirement from the BotLifeMatters spec.
 *
 * Every log entry is written to:
 *   1. In-memory store (for fast /api/audit queries)
 *   2. PostgreSQL via auditService (persistent)
 */

import { auditService } from '../services/auditService.js';

// In-memory circular buffer (last 1000 events for fast retrieval)
const MAX_BUFFER = 1000;
const auditBuffer = [];

export function auditLogger(req, res, next) {
  const startTime = Date.now();

  // Capture response after it's sent
  const originalSend = res.send.bind(res);
  res.send = function (body) {
    const duration = Date.now() - startTime;
    const entry = {
      id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      userId: req.user?.userId || 'anonymous',
      ipAddress: req.ip || req.connection?.remoteAddress || 'unknown',
      userAgent: req.headers['user-agent'] || '',
      durationMs: duration,
      // Never log Authorization headers or request bodies with secrets
      query: req.query,
    };

    // Push to in-memory buffer (circular)
    if (auditBuffer.length >= MAX_BUFFER) auditBuffer.shift();
    auditBuffer.push(entry);

    // Async persist to DB (non-blocking)
    auditService.persist(entry).catch(console.error);

    return originalSend(body);
  };

  next();
}

/**
 * Get the in-memory audit buffer (for quick reads without DB hit)
 */
export function getAuditBuffer() {
  return [...auditBuffer];
}
