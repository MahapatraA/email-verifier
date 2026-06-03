const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_LENGTH = 64;
const MAX_DOMAIN_LENGTH = 255;

function validateSyntax(email) {
  if (email === null || email === undefined) {
    return { valid: false, reason: "email is null or undefined" };
  }
  if (typeof email !== "string") {
    return { valid: false, reason: "email must be a string" };
  }
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return { valid: false, reason: "email is empty" };
  }

  if (trimmed.length > MAX_EMAIL_LENGTH) {
    return {
      valid: false,
      reason: `email exceeds maximum length of ${MAX_EMAIL_LENGTH} characters`,
    };
  }

  const atCount = (trimmed.match(/@/g) || []).length;
  if (atCount === 0) {
    return { valid: false, reason: "missing @ symbol" };
  }
  if (atCount > 1) {
    return { valid: false, reason: "multiple @ symbols found" };
  }

  const [local, domain] = trimmed.split("@");

  if (local.length === 0) {
    return { valid: false, reason: "local part is empty" };
  }
  if (local.length > MAX_LOCAL_LENGTH) {
    return {
      valid: false,
      reason: `local part exceeds ${MAX_LOCAL_LENGTH} characters`,
    };
  }
  if (local.startsWith(".") || local.endsWith(".")) {
    return { valid: false, reason: "local part cannot start or end with a dot" };
  }
  if (local.includes("..")) {
    return { valid: false, reason: "local part contains consecutive dots" };
  }
  const localRegex = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~.-]+$/;
  if (!localRegex.test(local)) {
    return { valid: false, reason: "local part contains invalid characters" };
  }

  if (!domain || domain.length === 0) {
    return { valid: false, reason: "domain part is empty" };
  }
  if (domain.length > MAX_DOMAIN_LENGTH) {
    return {
      valid: false,
      reason: `domain exceeds ${MAX_DOMAIN_LENGTH} characters`,
    };
  }
  if (!domain.includes(".")) {
    return { valid: false, reason: "domain has no TLD (missing dot)" };
  }
  const domainRegex =
    /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
  if (!domainRegex.test(domain)) {
    return { valid: false, reason: "domain format is invalid" };
  }

  return { valid: true, reason: null };
}

module.exports = { validateSyntax };