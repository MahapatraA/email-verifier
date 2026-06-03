const { validateSyntax } = require("../utils/syntaxValidator");
const { getMxRecords } = require("../utils/dnsLookup");
const { checkSmtp } = require("../utils/smtpChecker");
const { levenshteinDistance } = require("../utils/levenshtein");

const TYPO_MAP = {
  "gmial.com": "gmail.com",
  "gimal.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.cpm": "gmail.com",
  "yahooo.com": "yahoo.com",
  "yaho.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outlouk.com": "outlook.com",
  "outlook.con": "outlook.com",
  "iclod.com": "icloud.com",
  "icloud.con": "icloud.com",
};

const POPULAR_DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "protonmail.com",
  "live.com",
  "msn.com",
  "me.com",
  "aol.com",
];

const MAX_LEVENSHTEIN_DISTANCE = 2;

function suggestDomain(domain) {
  const lower = domain.toLowerCase();

  // 1. Fast-path: explicit typo map
  if (TYPO_MAP[lower]) return TYPO_MAP[lower];

  // 2. Fuzzy fallback
  let best = null;
  let bestDist = Infinity;

  for (const candidate of POPULAR_DOMAINS) {
    const dist = levenshteinDistance(lower, candidate);
    if (dist < bestDist && dist <= MAX_LEVENSHTEIN_DISTANCE) {
      bestDist = dist;
      best = candidate;
    }
  }

  return best;
}

function getDidYouMean(email) {
  if (!email || typeof email !== "string") return null;

  const atIndex = email.lastIndexOf("@");
  if (atIndex === -1) return null;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  const suggestion = suggestDomain(domain);

  if (!suggestion || suggestion === domain.toLowerCase()) return null;

  return `${local}@${suggestion}`;
}

async function verifyEmail(email) {
  const startTime = Date.now();

  // Build the base result skeleton
  const base = {
    email: email ?? null,
    result: "unknown",
    resultcode: 3,
    subresult: null,
    domain: null,
    mxRecords: [],
    didyoumean: null,
    executiontime: 0,
    error: null,
    timestamp: new Date().toISOString(),
  };

  function done(overrides) {
    const elapsed = (Date.now() - startTime) / 1000;
    return {
      ...base,
      ...overrides,
      executiontime: parseFloat(elapsed.toFixed(3)),
      timestamp: new Date().toISOString(),
    };
  }

  const syntax = validateSyntax(email);
  if (!syntax.valid) {
    // Check for typo even on syntax-invalid emails (best effort)
    const dym = getDidYouMean(typeof email === "string" ? email : "");

    return done({
      result: "invalid",
      resultcode: 6,
      subresult: "invalid_syntax",
      didyoumean: dym,
      error: syntax.reason,
    });
  }

  const atIndex = email.lastIndexOf("@");
  const domain = email.slice(atIndex + 1).toLowerCase();
  base.domain = domain;

  const didyoumean = getDidYouMean(email);
  if (didyoumean) {
    // Typo detected — no point doing SMTP on a broken domain
    return done({
      result: "invalid",
      resultcode: 6,
      subresult: "typo_detected",
      didyoumean,
    });
  }

  let mxRecords;
  try {
    mxRecords = await getMxRecords(domain);
    base.mxRecords = mxRecords;
  } catch (err) {
    const isNxDomain =
      err.code === "ENODATA" || err.code === "ENOTFOUND" || err.code === "ESERVFAIL";
    return done({
      result: "invalid",
      resultcode: 6,
      subresult: isNxDomain ? "domain_not_found" : "dns_lookup_failed",
      error: err.message,
    });
  }

  if (!mxRecords || mxRecords.length === 0) {
    return done({
      result: "invalid",
      resultcode: 6,
      subresult: "no_mx_records",
    });
  }

  let lastSmtpResult = null;

  for (const mx of mxRecords) {
    const smtpResult = await checkSmtp(mx, email);
    lastSmtpResult = smtpResult;

    if (smtpResult.result === "valid" || smtpResult.result === "invalid") {
      return done({
        result: smtpResult.result,
        resultcode: smtpResult.resultcode,
        subresult: smtpResult.subresult,
        error: smtpResult.error ?? null,
      });
    }
  }
  return done({
    result: lastSmtpResult?.result ?? "unknown",
    resultcode: lastSmtpResult?.resultcode ?? 3,
    subresult: lastSmtpResult?.subresult ?? "all_mx_unreachable",
    error: lastSmtpResult?.error ?? null,
  });
}

module.exports = { verifyEmail, getDidYouMean };