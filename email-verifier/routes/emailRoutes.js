"use strict";

const express = require("express");
const router = express.Router();
const { verifyEmail, getDidYouMean } = require("../src/emailVerifier");

function extractEmail(body, query) {
  const raw = body?.email ?? query?.email ?? null;
  return typeof raw === "string" ? raw.trim() : null;
}

router.post("/verify", async (req, res) => {
  try {
    const email = extractEmail(req.body, req.query);

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "email field is required",
      });
    }

    const result = await verifyEmail(email);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("[emailRoutes] /verify error:", err);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
});

router.get("/did-you-mean", (req, res) => {
  const email = extractEmail({}, req.query);

  if (!email) {
    return res.status(400).json({
      success: false,
      message: "email query parameter is required",
    });
  }

  const suggestion = getDidYouMean(email);

  return res.status(200).json({
    success: true,
    suggestion,
  });
});

module.exports = router;
