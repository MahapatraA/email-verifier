/**
 * server.js
 * Minimal Express server that mounts the email verification API.
 *
 * Usage:
 *   npm install express
 *   node server.js
 *
 * The email verification module itself has zero runtime dependencies —
 * Express is only needed if you want to expose it over HTTP.
 */

"use strict";

const express = require("express");
const emailRoutes = require("./routes/emailRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// CORS — adjust origin in production
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/email", emailRoutes);

// Health check
app.get("/health", (_req, res) =>
  res.json({ status: "ok", timestamp: new Date().toISOString() })
);

// 404 fallback
app.use((_req, res) => res.status(404).json({ success: false, message: "Not found" }));

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Email Verification API running on http://localhost:${PORT}`);
  console.log(`  POST /api/email/verify`);
  console.log(`  GET  /api/email/did-you-mean?email=<address>`);
});

module.exports = app; // exported for integration tests
