/**
 * routes/auth.js — Authentication Routes
 *
 * POST /api/auth/register   — Create new agent account
 * POST /api/auth/login      — Login and receive JWT
 * POST /api/auth/refresh    — Refresh access token
 * POST /api/auth/logout     — Invalidate refresh token
 * GET  /api/auth/me         — Get current user info
 */

const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { body, validationResult } = require("express-validator");

const config = require("../config");
const { authenticateToken } = require("../middleware/auth");
const { createError } = require("../middleware/errorHandler");

const router = express.Router();

// ─── Helpers ─────────────────────────────────────────────────────────────────
function generateTokens(user) {
  const payload = { id: user.id, username: user.username, role: user.role };

  const accessToken = jwt.sign(payload, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN,
  });

  const refreshToken = jwt.sign(payload, config.REFRESH_TOKEN_SECRET, {
    expiresIn: config.REFRESH_TOKEN_EXPIRES_IN,
  });

  return { accessToken, refreshToken };
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// ─── POST /register ───────────────────────────────────────────────────────────
router.post(
  "/register",
  [
    body("username")
      .trim()
      .isLength({ min: 3, max: 64 })
      .withMessage("Username must be 3–64 characters."),
    body("email").isEmail().withMessage("Invalid email address."),
    body("password")
      .isLength({ min: 8 })
      .withMessage("Password must be at least 8 characters."),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { username, email, password } = req.body;
      const db = req.app.locals.db;

      // Check for existing user
      const exists = await db.query(
        "SELECT id FROM users WHERE username = $1 OR email = $2",
        [username, email]
      );
      if (exists.rows.length > 0) {
        return res.status(409).json({ error: "Username or email already taken." });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      // Create user + agent profile + default spending policy in a transaction
      const client = await db.connect();
      try {
        await client.query("BEGIN");

        const userResult = await client.query(
          `INSERT INTO users (username, email, password_hash) VALUES ($1, $2, $3) RETURNING id, username, email, role`,
          [username, email, passwordHash]
        );
        const user = userResult.rows[0];

        await client.query(
          `INSERT INTO agent_profiles (user_id, agent_name) VALUES ($1, $2)`,
          [user.id, username]
        );

        await client.query(
          `INSERT INTO spending_policies (user_id) VALUES ($1)`,
          [user.id]
        );

        // Log it
        await client.query(
          `INSERT INTO system_logs (user_id, event_type, message) VALUES ($1, 'auth', 'New agent registered')`,
          [user.id]
        );

        await client.query("COMMIT");

        const { accessToken, refreshToken } = generateTokens(user);
        const tokenHash = hashToken(refreshToken);
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

        await db.query(
          `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
          [user.id, tokenHash, expiresAt]
        );

        res.status(201).json({
          message: "Agent registered. Welcome to the Shadow Monarch System.",
          accessToken,
          refreshToken,
          user: { id: user.id, username: user.username, email: user.email, role: user.role },
        });
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /login ──────────────────────────────────────────────────────────────
router.post(
  "/login",
  [
    body("username").trim().notEmpty().withMessage("Username is required."),
    body("password").notEmpty().withMessage("Password is required."),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { username, password } = req.body;
      const db = req.app.locals.db;

      const result = await db.query(
        `SELECT id, username, email, role, password_hash, is_active FROM users WHERE username = $1`,
        [username]
      );

      const user = result.rows[0];

      if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        return res.status(401).json({ error: "Invalid credentials. Access denied." });
      }

      if (!user.is_active) {
        return res.status(403).json({ error: "Agent account is suspended." });
      }

      const { accessToken, refreshToken } = generateTokens(user);
      const tokenHash = hashToken(refreshToken);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      // Store refresh token
      await db.query(
        `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [user.id, tokenHash, expiresAt]
      );

      // Audit log
      await db.query(
        `INSERT INTO system_logs (user_id, event_type, message, metadata) VALUES ($1, 'auth', 'Agent login', $2)`,
        [user.id, JSON.stringify({ ip: req.ip })]
      );

      res.json({
        accessToken,
        refreshToken,
        user: { id: user.id, username: user.username, email: user.email, role: user.role },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /refresh ────────────────────────────────────────────────────────────
router.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res.status(400).json({ error: "Refresh token required." });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, config.REFRESH_TOKEN_SECRET);
    } catch {
      return res.status(403).json({ error: "Invalid or expired refresh token." });
    }

    const db = req.app.locals.db;
    const tokenHash = hashToken(refreshToken);

    const stored = await db.query(
      `SELECT id FROM refresh_tokens WHERE token_hash = $1 AND expires_at > NOW()`,
      [tokenHash]
    );

    if (!stored.rows.length) {
      return res.status(403).json({ error: "Refresh token revoked or expired." });
    }

    const userResult = await db.query(
      `SELECT id, username, role FROM users WHERE id = $1 AND is_active = TRUE`,
      [decoded.id]
    );
    const user = userResult.rows[0];
    if (!user) return res.status(403).json({ error: "User not found." });

    const { accessToken, refreshToken: newRefresh } = generateTokens(user);
    const newHash = hashToken(newRefresh);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Rotate refresh token
    await db.query(`DELETE FROM refresh_tokens WHERE token_hash = $1`, [tokenHash]);
    await db.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
      [user.id, newHash, expiresAt]
    );

    res.json({ accessToken, refreshToken: newRefresh });
  } catch (err) {
    next(err);
  }
});

// ─── POST /logout ─────────────────────────────────────────────────────────────
router.post("/logout", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      const db = req.app.locals.db;
      const tokenHash = hashToken(refreshToken);
      await db.query(`DELETE FROM refresh_tokens WHERE token_hash = $1`, [tokenHash]);
    }
    res.json({ message: "Logged out. System connection terminated." });
  } catch (err) {
    next(err);
  }
});

// ─── GET /me ──────────────────────────────────────────────────────────────────
router.get("/me", authenticateToken, async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `SELECT u.id, u.username, u.email, u.role, u.created_at,
              ap.agent_name, ap.level, ap.exp, ap.rank, ap.class
       FROM users u
       LEFT JOIN agent_profiles ap ON ap.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ error: "User not found." });
    }
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
