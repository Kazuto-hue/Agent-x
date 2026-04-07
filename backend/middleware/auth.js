/**
 * middleware/auth.js — JWT Authentication Middleware
 */

const jwt = require("jsonwebtoken");
const config = require("../config");

/**
 * Middleware: verify Bearer JWT token.
 * Attaches decoded payload to req.user.
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // "Bearer <token>"

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET);
    req.user = decoded; // { id, username, role, iat, exp }
    next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ error: "Token expired. Please refresh." });
    }
    return res.status(403).json({ error: "Invalid token." });
  }
}

/**
 * Middleware: require admin role.
 * Must be used AFTER authenticateToken.
 */
function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ error: "Insufficient permissions." });
  }
  next();
}

module.exports = { authenticateToken, requireAdmin };
