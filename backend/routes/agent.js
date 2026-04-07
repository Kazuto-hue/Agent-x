/**
 * routes/agent.js — Agent Profile & Dashboard Routes
 *
 * GET  /api/agent/profile         — Full agent profile with stats
 * PUT  /api/agent/profile         — Update agent name / class
 * GET  /api/agent/stats           — Stat attributes (STR, INT, AGI, etc.)
 * PUT  /api/agent/stats           — Allocate stat points
 * GET  /api/agent/skills          — List unlocked skills
 * POST /api/agent/skills          — Unlock a new skill (admin / quest reward)
 * POST /api/agent/exp             — Add EXP (triggered by quest completion / payment actions)
 */

const express = require("express");
const { body, validationResult } = require("express-validator");
const { createError } = require("../middleware/errorHandler");

const router = express.Router();

// ─── GET /profile ─────────────────────────────────────────────────────────────
router.get("/profile", async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `SELECT ap.*, u.username, u.email
       FROM agent_profiles ap
       JOIN users u ON u.id = ap.user_id
       WHERE ap.user_id = $1`,
      [req.user.id]
    );

    if (!result.rows.length) {
      return next(createError("Agent profile not found.", 404));
    }

    const profile = result.rows[0];

    // Also fetch skills
    const skillsResult = await db.query(
      `SELECT id, name, rank, description, unlocked_at
       FROM skills WHERE user_id = $1 ORDER BY unlocked_at DESC`,
      [req.user.id]
    );

    res.json({ ...profile, skills: skillsResult.rows });
  } catch (err) {
    next(err);
  }
});

// ─── PUT /profile ─────────────────────────────────────────────────────────────
router.put(
  "/profile",
  [
    body("agent_name").optional().trim().isLength({ min: 1, max: 128 }),
    body("class").optional().trim().isLength({ min: 1, max: 64 }),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { agent_name, class: agentClass } = req.body;
      const db = req.app.locals.db;

      const result = await db.query(
        `UPDATE agent_profiles
         SET agent_name = COALESCE($1, agent_name),
             class      = COALESCE($2, class)
         WHERE user_id = $3
         RETURNING *`,
        [agent_name || null, agentClass || null, req.user.id]
      );

      res.json({ message: "Profile updated.", profile: result.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET /stats ───────────────────────────────────────────────────────────────
router.get("/stats", async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `SELECT strength, intelligence, agility, endurance, mana, charisma, available_points, level
       FROM agent_profiles WHERE user_id = $1`,
      [req.user.id]
    );
    if (!result.rows.length) return next(createError("Profile not found.", 404));
    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// ─── PUT /stats — Allocate available stat points ──────────────────────────────
const STAT_FIELDS = ["strength", "intelligence", "agility", "endurance", "mana", "charisma"];

router.put(
  "/stats",
  [
    body("allocations")
      .isObject()
      .withMessage("allocations must be an object like { strength: 2, agility: 1 }"),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { allocations } = req.body; // e.g. { strength: 2, agility: 1 }
      const db = req.app.locals.db;

      // Validate keys and values
      const totalPointsSpent = Object.entries(allocations).reduce((sum, [key, val]) => {
        if (!STAT_FIELDS.includes(key)) throw createError(`Invalid stat: ${key}`, 400);
        if (!Number.isInteger(val) || val < 0) throw createError(`Invalid value for ${key}`, 400);
        return sum + val;
      }, 0);

      if (totalPointsSpent === 0) {
        return res.status(400).json({ error: "No points to allocate." });
      }

      // Check available points
      const profileResult = await db.query(
        `SELECT available_points FROM agent_profiles WHERE user_id = $1`,
        [req.user.id]
      );
      const profile = profileResult.rows[0];
      if (!profile) return next(createError("Profile not found.", 404));

      if (totalPointsSpent > profile.available_points) {
        return res.status(400).json({
          error: `Not enough points. You have ${profile.available_points}, tried to spend ${totalPointsSpent}.`,
        });
      }

      // Build dynamic SET clause
      const setClauses = Object.keys(allocations).map(
        (stat, i) => `${stat} = LEAST(${stat} + $${i + 1}, 100)`
      );
      const values = Object.values(allocations);
      const newPointsIdx = values.length + 1;
      const userIdIdx = values.length + 2;

      setClauses.push(`available_points = available_points - $${newPointsIdx}`);

      const sql = `UPDATE agent_profiles SET ${setClauses.join(", ")} WHERE user_id = $${userIdIdx} RETURNING *`;
      const updated = await db.query(sql, [...values, totalPointsSpent, req.user.id]);

      res.json({ message: "Stat points allocated.", profile: updated.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// ─── GET /skills ──────────────────────────────────────────────────────────────
router.get("/skills", async (req, res, next) => {
  try {
    const db = req.app.locals.db;
    const result = await db.query(
      `SELECT id, name, rank, description, unlocked_at
       FROM skills WHERE user_id = $1 ORDER BY rank DESC, unlocked_at DESC`,
      [req.user.id]
    );
    res.json({ skills: result.rows });
  } catch (err) {
    next(err);
  }
});

// ─── POST /skills — Unlock a skill ────────────────────────────────────────────
router.post(
  "/skills",
  [
    body("name").trim().notEmpty().isLength({ max: 128 }),
    body("rank")
      .optional()
      .isIn(["S", "A", "B", "C", "D", "E"])
      .withMessage("Rank must be S/A/B/C/D/E"),
    body("description").optional().trim().isLength({ max: 512 }),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { name, rank = "E", description } = req.body;
      const db = req.app.locals.db;

      const result = await db.query(
        `INSERT INTO skills (user_id, name, rank, description) VALUES ($1, $2, $3, $4) RETURNING *`,
        [req.user.id, name, rank, description || null]
      );

      res.status(201).json({ message: "Skill unlocked.", skill: result.rows[0] });
    } catch (err) {
      next(err);
    }
  }
);

// ─── POST /exp — Add EXP & handle level-up ────────────────────────────────────
router.post(
  "/exp",
  [body("amount").isInt({ min: 1 }).withMessage("EXP amount must be a positive integer.")],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

      const { amount } = req.body;
      const db = req.app.locals.db;

      const profileResult = await db.query(
        `SELECT level, exp, exp_to_next, available_points FROM agent_profiles WHERE user_id = $1`,
        [req.user.id]
      );
      let { level, exp, exp_to_next, available_points } = profileResult.rows[0];

      let newExp = exp + amount;
      let newLevel = level;
      let newExpToNext = exp_to_next;
      let newPoints = available_points;
      let leveledUp = false;
      const RANKS = ["E-Rank Hunter", "D-Rank Hunter", "C-Rank Hunter", "B-Rank Hunter", "A-Rank Hunter", "S-Rank Hunter", "National Level Hunter", "Shadow Monarch"];

      // Level-up loop
      while (newExp >= newExpToNext) {
        newExp -= newExpToNext;
        newLevel += 1;
        newExpToNext = Math.floor(newExpToNext * 1.25);
        newPoints += 5; // 5 stat points per level
        leveledUp = true;
      }

      const newRank = RANKS[Math.min(Math.floor(newLevel / 10), RANKS.length - 1)];

      await db.query(
        `UPDATE agent_profiles
         SET exp = $1, level = $2, exp_to_next = $3, available_points = $4, rank = $5
         WHERE user_id = $6`,
        [newExp, newLevel, newExpToNext, newPoints, newRank, req.user.id]
      );

      res.json({
        exp: newExp,
        level: newLevel,
        exp_to_next: newExpToNext,
        rank: newRank,
        available_points: newPoints,
        leveled_up: leveledUp,
        message: leveledUp
          ? `⬆ Level up! You are now Level ${newLevel}!`
          : `+${amount} EXP gained.`,
      });
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
