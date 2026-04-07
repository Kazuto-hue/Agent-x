/**
 * SHADOW MONARCH — BotLifeMatters Backend
 * Agent-X Middleware: x402 Protocol + Algorand SDK
 * Mini-SIH 2026 | Team BotLifeMatters
 */

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authMiddleware } from './middleware/auth.js';
import { auditLogger } from './middleware/auditLogger.js';

// Routes
import authRoutes from './routes/auth.js';
import agentRoutes from './routes/agent.js';
import walletRoutes from './routes/wallet.js';
import paymentRoutes from './routes/payment.js';
import guardrailRoutes from './routes/guardrails.js';
import auditRoutes from './routes/audit.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();

// ── Security & Middleware ──────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({ origin: config.CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan('combined'));

// Global rate limiter (protects against DDoS and runaway agents)
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests from this IP.' },
});
app.use(globalLimiter);

// Audit every incoming request
app.use(auditLogger);

// ── Public Routes (No Auth Required) ──────────────────────────────────────────
app.use('/api/auth', authRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ONLINE',
    system: 'Shadow Monarch Agent-X Middleware',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// ── Protected Routes (Auth Required) ──────────────────────────────────────────
app.use('/api/dashboard', authMiddleware, dashboardRoutes);
app.use('/api/agent', authMiddleware, agentRoutes);
app.use('/api/wallet', authMiddleware, walletRoutes);
app.use('/api/payment', authMiddleware, paymentRoutes);
app.use('/api/guardrails', authMiddleware, guardrailRoutes);
app.use('/api/audit', authMiddleware, auditRoutes);

// ── Global Error Handler ───────────────────────────────────────────────────────
app.use(errorHandler);

// ── Start Server ───────────────────────────────────────────────────────────────
app.listen(config.PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════════╗
  ║   SHADOW MONARCH — Agent-X Backend v1.0.0    ║
  ║   BotLifeMatters | Mini-SIH 2026             ║
  ╠══════════════════════════════════════════════╣
  ║  Status  : ONLINE                            ║
  ║  Port    : ${String(config.PORT).padEnd(34)}║
  ║  Mode    : ${config.NODE_ENV.padEnd(34)}║
  ╚══════════════════════════════════════════════╝
  `);
});

export default app;
