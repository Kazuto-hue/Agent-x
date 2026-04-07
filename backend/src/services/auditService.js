/**
 * Audit Service
 *
 * Maintains a transparent, immutable audit trail — a core BotLifeMatters requirement.
 * Every payment, guardrail check, and agent action is recorded here.
 *
 * In production: writes to PostgreSQL. In dev: in-memory + console.
 */

const auditLog = []; // In-memory log (replace with DB in production)

/**
 * Log a structured audit event
 */
export async function log(entry) {
  const record = {
    id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };

  auditLog.push(record);
  if (auditLog.length > 10000) auditLog.shift(); // circular buffer

  // In development, pretty-print important events
  if (process.env.NODE_ENV !== 'production') {
    const color = getEventColor(entry.event);
    console.log(`${color}[AUDIT]${RESET} ${record.timestamp} | ${entry.event} | user:${entry.userId || '-'} | ${getEventSummary(entry)}`);
  }

  return record;
}

/**
 * Persist to DB (stub — implement with your ORM/query builder)
 */
export async function persist(entry) {
  // TODO: replace with actual DB write
  // await db.query('INSERT INTO audit_log ...', [...]);
  return entry;
}

/**
 * Query audit logs with filters
 */
export function query({ userId, event, limit = 50, offset = 0, fromDate, toDate } = {}) {
  let results = [...auditLog];

  if (userId) results = results.filter(r => r.userId === userId);
  if (event) results = results.filter(r => r.event === event);
  if (fromDate) results = results.filter(r => r.timestamp >= fromDate);
  if (toDate) results = results.filter(r => r.timestamp <= toDate);

  // Most recent first
  results.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    total: results.length,
    records: results.slice(offset, offset + limit),
  };
}

/**
 * Get payment-specific audit trail for a transaction
 */
export function getPaymentTrail(txId) {
  return auditLog.filter(r =>
    r.txId === txId ||
    r.requestId === txId
  ).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

// ── Console Colors ────────────────────────────────────────────────────────────
const RESET = '\x1b[0m';
const COLORS = {
  PAYMENT_EXECUTED: '\x1b[32m',         // green
  PAYMENT_REQUIRED_DETECTED: '\x1b[33m', // yellow
  PAYMENT_BLOCKED_BY_GUARDRAIL: '\x1b[31m', // red
  AGENT_REQUEST_START: '\x1b[36m',       // cyan
  AGENT_REQUEST_COMPLETED: '\x1b[32m',   // green
  default: '\x1b[37m',                   // white
};

function getEventColor(event) {
  return COLORS[event] || COLORS.default;
}

function getEventSummary(entry) {
  if (entry.txId) return `txId:${entry.txId}`;
  if (entry.targetUrl) return `url:${entry.targetUrl}`;
  if (entry.reason) return `reason:${entry.reason}`;
  return '';
}

export const auditService = { log, persist, query, getPaymentTrail };
