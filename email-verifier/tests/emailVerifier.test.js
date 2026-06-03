"use strict";
jest.mock("dns", () => ({
  promises: {
    resolveMx: jest.fn(),
  },
}));

jest.mock("../utils/smtpChecker", () => ({
  checkSmtp: jest.fn(),
  interpretSmtpCode: jest.requireActual("../utils/smtpChecker").interpretSmtpCode,
}));

const dns = require("dns");
const { checkSmtp, interpretSmtpCode } = require("../utils/smtpChecker");
const { verifyEmail, getDidYouMean } = require("../src/emailVerifier");
const { validateSyntax } = require("../utils/syntaxValidator");
const { levenshteinDistance } = require("../utils/levenshtein");

function mockDns(mxHosts) {
  dns.promises.resolveMx.mockResolvedValue(
    mxHosts.map((h, i) => ({ exchange: h, priority: (i + 1) * 10 }))
  );
}

function mockSmtp(result) {
  checkSmtp.mockResolvedValue(result);
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("levenshteinDistance()", () => {
  test("returns 0 for identical strings", () => {
    expect(levenshteinDistance("gmail.com", "gmail.com")).toBe(0);
  });

  test("returns correct distance for one substitution", () => {
    // gmial vs gmail → 2 swaps = edit dist 2
    expect(levenshteinDistance("gmial", "gmail")).toBe(2);
  });

  test("returns correct distance for one insertion", () => {
    expect(levenshteinDistance("yahooo", "yahoo")).toBe(1);
  });

  test("returns correct distance for one deletion", () => {
    expect(levenshteinDistance("outloo", "outlook")).toBe(1);
  });

  test("handles empty strings", () => {
    expect(levenshteinDistance("", "abc")).toBe(3);
    expect(levenshteinDistance("abc", "")).toBe(3);
    expect(levenshteinDistance("", "")).toBe(0);
  });
});

describe("validateSyntax()", () => {
  describe("valid email formats pass", () => {
    const valid = [
      "user@example.com",
      "first.last@domain.org",
      "user+tag@sub.domain.co.uk",
      "user123@test-domain.io",
      "a@b.co",
      "user_name@my-company.com",
    ];
    valid.forEach((email) => {
      test(`accepts "${email}"`, () => {
        expect(validateSyntax(email).valid).toBe(true);
      });
    });
  });

  describe("invalid formats are rejected", () => {
    test("rejects null", () => {
      expect(validateSyntax(null).valid).toBe(false);
    });

    test("rejects undefined", () => {
      expect(validateSyntax(undefined).valid).toBe(false);
    });

    test("rejects empty string", () => {
      expect(validateSyntax("").valid).toBe(false);
    });

    test("rejects missing @ symbol", () => {
      const res = validateSyntax("invalidemail.com");
      expect(res.valid).toBe(false);
      expect(res.reason).toMatch(/missing @/i);
    });

    test("rejects multiple @ symbols", () => {
      const res = validateSyntax("user@@domain.com");
      expect(res.valid).toBe(false);
      expect(res.reason).toMatch(/multiple @/i);
    });

    test("rejects double dots in local part", () => {
      const res = validateSyntax("us..er@domain.com");
      expect(res.valid).toBe(false);
      expect(res.reason).toMatch(/consecutive dots/i);
    });

    test("rejects local part starting with a dot", () => {
      expect(validateSyntax(".user@domain.com").valid).toBe(false);
    });

    test("rejects domain without TLD", () => {
      const res = validateSyntax("user@nodot");
      expect(res.valid).toBe(false);
      expect(res.reason).toMatch(/TLD|dot/i);
    });

    test("rejects email exceeding 254 characters", () => {
      const longEmail = "a".repeat(245) + "@b.com"; // >254 chars
      expect(validateSyntax(longEmail).valid).toBe(false);
    });
  });
});

describe("interpretSmtpCode()", () => {
  test("250 → valid / mailbox_exists", () => {
    const r = interpretSmtpCode(250);
    expect(r.result).toBe("valid");
    expect(r.resultcode).toBe(1);
    expect(r.subresult).toBe("mailbox_exists");
  });

  test("550 → invalid / mailbox_does_not_exist", () => {
    const r = interpretSmtpCode(550);
    expect(r.result).toBe("invalid");
    expect(r.resultcode).toBe(6);
    expect(r.subresult).toBe("mailbox_does_not_exist");
  });

  test("450 → unknown / greylisted", () => {
    const r = interpretSmtpCode(450);
    expect(r.result).toBe("unknown");
    expect(r.resultcode).toBe(3);
    expect(r.subresult).toBe("greylisted");
  });

  test("451 → unknown / greylisted", () => {
    expect(interpretSmtpCode(451).result).toBe("unknown");
  });

  test("554 → invalid", () => {
    expect(interpretSmtpCode(554).result).toBe("invalid");
  });
});

describe("getDidYouMean()", () => {
  test("suggests gmail.com for gmial.com", () => {
    expect(getDidYouMean("user@gmial.com")).toBe("user@gmail.com");
  });

  test("suggests yahoo.com for yahooo.com", () => {
    expect(getDidYouMean("user@yahooo.com")).toBe("user@yahoo.com");
  });

  test("suggests hotmail.com for hotmial.com", () => {
    expect(getDidYouMean("user@hotmial.com")).toBe("user@hotmail.com");
  });

  test("suggests outlook.com for outlok.com", () => {
    expect(getDidYouMean("user@outlok.com")).toBe("user@outlook.com");
  });

  test("returns null for a correctly spelled domain", () => {
    expect(getDidYouMean("user@gmail.com")).toBeNull();
  });

  test("returns null for a completely unknown domain", () => {
    expect(getDidYouMean("user@mycompanydomain.io")).toBeNull();
  });

  test("returns null for null input", () => {
    expect(getDidYouMean(null)).toBeNull();
  });

  test("returns null for empty string", () => {
    expect(getDidYouMean("")).toBeNull();
  });

  test("preserves the original local part casing", () => {
    const result = getDidYouMean("John.Doe@gmial.com");
    expect(result).toBe("John.Doe@gmail.com");
  });
});

describe("verifyEmail()", () => {
  describe("edge cases", () => {
    test("handles null gracefully", async () => {
      const res = await verifyEmail(null);
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("invalid_syntax");
    });

    test("handles undefined gracefully", async () => {
      const res = await verifyEmail(undefined);
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("invalid_syntax");
    });

    test("handles empty string gracefully", async () => {
      const res = await verifyEmail("");
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("invalid_syntax");
    });

    test("handles very long email (>254 chars)", async () => {
      const longEmail = "a".repeat(245) + "@b.com";
      const res = await verifyEmail(longEmail);
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("invalid_syntax");
    });

    test("rejects multiple @ symbols", async () => {
      const res = await verifyEmail("user@@example.com");
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("invalid_syntax");
    });
  });

  describe("typo detection", () => {
    test("returns typo_detected for gmial.com without hitting DNS", async () => {
      const res = await verifyEmail("user@gmial.com");
      expect(res.result).toBe("invalid");
      expect(res.resultcode).toBe(6);
      expect(res.subresult).toBe("typo_detected");
      expect(res.didyoumean).toBe("user@gmail.com");
      expect(dns.promises.resolveMx).not.toHaveBeenCalled();
    });
  });

  describe("DNS lookup failures", () => {
    test("returns domain_not_found when MX lookup throws ENOTFOUND", async () => {
      const err = new Error("getaddrinfo ENOTFOUND bogus.xyz");
      err.code = "ENOTFOUND";
      dns.promises.resolveMx.mockRejectedValue(err);

      const res = await verifyEmail("user@bogus.xyz");
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("domain_not_found");
    });

    test("returns domain_not_found when MX lookup throws ENODATA", async () => {
      const err = new Error("ENODATA");
      err.code = "ENODATA";
      dns.promises.resolveMx.mockRejectedValue(err);

      const res = await verifyEmail("user@nodns.example");
      expect(res.subresult).toBe("domain_not_found");
    });

    test("returns no_mx_records when MX list is empty", async () => {
      dns.promises.resolveMx.mockResolvedValue([]);

      const res = await verifyEmail("user@nomx.example.com");
      expect(res.result).toBe("invalid");
      expect(res.subresult).toBe("no_mx_records");
    });
  });

  describe("SMTP results", () => {
    test("returns valid when SMTP responds 250", async () => {
      mockDns(["mx.example.com"]);
      mockSmtp({ result: "valid", resultcode: 1, subresult: "mailbox_exists" });

      const res = await verifyEmail("user@example.com");
      expect(res.result).toBe("valid");
      expect(res.resultcode).toBe(1);
      expect(res.subresult).toBe("mailbox_exists");
    });

    test("returns invalid when SMTP responds 550 (mailbox does not exist)", async () => {
      mockDns(["mx.example.com"]);
      mockSmtp({ result: "invalid", resultcode: 6, subresult: "mailbox_does_not_exist" });

      const res = await verifyEmail("ghost@example.com");
      expect(res.result).toBe("invalid");
      expect(res.resultcode).toBe(6);
      expect(res.subresult).toBe("mailbox_does_not_exist");
    });

    test("returns unknown when SMTP responds 450 (greylisted)", async () => {
      mockDns(["mx.example.com"]);
      mockSmtp({ result: "unknown", resultcode: 3, subresult: "greylisted" });

      const res = await verifyEmail("user@example.com");
      expect(res.result).toBe("unknown");
      expect(res.resultcode).toBe(3);
      expect(res.subresult).toBe("greylisted");
    });

    test("returns unknown on connection timeout", async () => {
      mockDns(["mx.slow.com"]);
      mockSmtp({ result: "unknown", resultcode: 3, subresult: "connection_timeout" });

      const res = await verifyEmail("user@slow.com");
      expect(res.result).toBe("unknown");
      expect(res.subresult).toBe("connection_timeout");
    });

    test("falls back to next MX on connection error, resolves on second", async () => {
      mockDns(["mx1.example.com", "mx2.example.com"]);
      checkSmtp
        .mockResolvedValueOnce({
          result: "unknown",
          resultcode: 3,
          subresult: "connection_refused",
        })
        .mockResolvedValueOnce({
          result: "valid",
          resultcode: 1,
          subresult: "mailbox_exists",
        });

      const res = await verifyEmail("user@example.com");
      expect(res.result).toBe("valid");
      expect(checkSmtp).toHaveBeenCalledTimes(2);
    });
  });

  describe("result object shape", () => {
    test("result contains all required fields", async () => {
      mockDns(["mx.example.com"]);
      mockSmtp({ result: "valid", resultcode: 1, subresult: "mailbox_exists" });

      const res = await verifyEmail("user@example.com");

      expect(res).toHaveProperty("email");
      expect(res).toHaveProperty("result");
      expect(res).toHaveProperty("resultcode");
      expect(res).toHaveProperty("subresult");
      expect(res).toHaveProperty("domain");
      expect(res).toHaveProperty("mxRecords");
      expect(res).toHaveProperty("executiontime");
      expect(res).toHaveProperty("error");
      expect(res).toHaveProperty("timestamp");
    });

    test("mxRecords is populated after successful DNS lookup", async () => {
      mockDns(["mx1.example.com", "mx2.example.com"]);
      mockSmtp({ result: "valid", resultcode: 1, subresult: "mailbox_exists" });

      const res = await verifyEmail("user@example.com");
      expect(res.mxRecords).toEqual(["mx1.example.com", "mx2.example.com"]);
    });

    test("executiontime is a non-negative number", async () => {
      mockDns(["mx.example.com"]);
      mockSmtp({ result: "valid", resultcode: 1, subresult: "mailbox_exists" });

      const res = await verifyEmail("user@example.com");
      expect(typeof res.executiontime).toBe("number");
      expect(res.executiontime).toBeGreaterThanOrEqual(0);
    });

    test("timestamp is a valid ISO 8601 string", async () => {
      const res = await verifyEmail(null);
      expect(() => new Date(res.timestamp)).not.toThrow();
      expect(new Date(res.timestamp).toISOString()).toBe(res.timestamp);
    });
  });
});