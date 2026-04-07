/**
 * Shadow Monarch System — Backend Server
 * Agent-X / BotLifeMatters | x402 Middleware for AI Agent Payments
 *
 * Stack: Node.js + Express + PostgreSQL + Redis
 * Payment Protocol: x402 over Algorand SDK
 */

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const { createClient } = require("redis");
const { Pool } = require("pg");

const authRoutes = require("./routes/auth");
const agentRoutes = require("./routes/agent");
const financeRoutes = require("./routes/finance");
const walletRoutes = require("./routes/wallet");
const paymentRoutes = require("./routes/payment");

const { errorHandler } = require("./middleware/errorHandler");
const { authenticateToken } = require("./middleware/auth");
const config = require("./config");

const app = express();

// ─── Global Middleware ──────────────────────────────────────────────────────
app.use(helmet());
app.use(
  cors({
    origin: config.ALLOWED_ORIGINS,
    credentials: true,
  })
);
app.use(morgan("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Rate limiting — protect all endpoints
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  message: { error: "Too many requests. Slow down, Agent." },
});
app.use(limiter);

// ─── Database Connections ───────────────────────────────────────────────────
const db = new Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

const redisClient = createClient({ url: config.REDIS_URL });
redisClient.on("error", (err) => console.error("Redis error:", err));
redisClient.connect().catch(console.error);

// Attach db and redis to app for route access
app.locals.db = db;
app.locals.redis = redisClient;

// ─── Health Check ───────────────────────────────────────────────────────────
app.get("/health", async (req, res) => {
  const dbStatus = await db.query("SELECT 1").then(() => "ok").catch(() => "error");
  const redisStatus = redisClient.isReady ? "ok" : "error";
  res.json({
    status: "online",
    system: "Shadow Monarch",
    db: dbStatus,
    redis: redisStatus,
    timestamp: new Date().toISOString(),
  });
});

// ─── Routes ─────────────────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);                        // Login, register, token refresh
app.use("/api/agent", authenticateToken, agentRoutes);   // Agent stats & profile
app.use("/api/finance", authenticateToken, financeRoutes); // Treasury, spending limits
app.use("/api/wallet", authenticateToken, walletRoutes); // Algorand wallet
app.use("/api/payment", authenticateToken, paymentRoutes); // x402 middleware proxy

// ─── Global Error Handler ───────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ────────────────────────────────────────────────────────────
const PORT = config.PORT || 5000;
app.listen(PORT, () => {
  console.log(`
  ◈  Shadow Monarch System — Backend Online
  ─────────────────────────────────────────
  Port:        ${PORT}
  Environment: ${config.NODE_ENV}
  DB:          PostgreSQL connected
  Cache:       Redis connected
  Protocol:    x402 / Algorand SDK
  `);
});

module.exports = app;
