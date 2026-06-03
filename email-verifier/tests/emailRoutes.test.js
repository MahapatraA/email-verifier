"use strict";
jest.mock("../src/emailVerifier", () => ({
  verifyEmail: jest.fn(),
  getDidYouMean: jest.fn(),
}));

const express = require("express");
const request = require("supertest"); // npm i -D supertest
const emailRoutes = require("../routes/emailRoutes");
const { verifyEmail, getDidYouMean } = require("../src/emailVerifier");

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/email", emailRoutes);
  return app;
}

beforeEach(() => jest.clearAllMocks());

describe("POST /api/email/verify", () => {
  test("returns 400 when email field is missing", async () => {
    const res = await request(buildApp())
      .post("/api/email/verify")
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/email field is required/i);
  });

  test("returns 200 with verification result on valid request", async () => {
    verifyEmail.mockResolvedValue({
      email: "user@example.com",
      result: "valid",
      resultcode: 1,
      subresult: "mailbox_exists",
      domain: "example.com",
      mxRecords: ["mx.example.com"],
      didyoumean: null,
      executiontime: 0.5,
      error: null,
      timestamp: "2026-02-11T10:00:00.000Z",
    });

    const res = await request(buildApp())
      .post("/api/email/verify")
      .send({ email: "user@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.result).toBe("valid");
    expect(verifyEmail).toHaveBeenCalledWith("user@example.com");
  });

  test("returns 200 with invalid result for bad mailbox", async () => {
    verifyEmail.mockResolvedValue({
      email: "ghost@example.com",
      result: "invalid",
      resultcode: 6,
      subresult: "mailbox_does_not_exist",
      domain: "example.com",
      mxRecords: [],
      didyoumean: null,
      executiontime: 0.8,
      error: null,
      timestamp: "2026-02-11T10:00:00.000Z",
    });

    const res = await request(buildApp())
      .post("/api/email/verify")
      .send({ email: "ghost@example.com" });

    expect(res.status).toBe(200);
    expect(res.body.data.result).toBe("invalid");
  });

  test("returns 500 when verifyEmail throws unexpectedly", async () => {
    verifyEmail.mockRejectedValue(new Error("Unexpected crash"));

    const res = await request(buildApp())
      .post("/api/email/verify")
      .send({ email: "user@example.com" });

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });
});

describe("GET /api/email/did-you-mean", () => {
  test("returns 400 when email query param is missing", async () => {
    const res = await request(buildApp()).get("/api/email/did-you-mean");
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test("returns suggestion when typo detected", async () => {
    getDidYouMean.mockReturnValue("user@gmail.com");

    const res = await request(buildApp()).get(
      "/api/email/did-you-mean?email=user@gmial.com"
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.suggestion).toBe("user@gmail.com");
  });

  test("returns null suggestion for correct domain", async () => {
    getDidYouMean.mockReturnValue(null);

    const res = await request(buildApp()).get(
      "/api/email/did-you-mean?email=user@gmail.com"
    );

    expect(res.status).toBe(200);
    expect(res.body.suggestion).toBeNull();
  });
});
