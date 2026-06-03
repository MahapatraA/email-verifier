# Email Verification Module

A Node.js module that verifies email addresses using DNS MX lookups and SMTP handshaking, with built-in typo detection via the Levenshtein distance algorithm.

---

## Project Structure

```
email-verification-module/
├── src/
│   ├── index.js            # Entry point / demo runner
│   └── emailVerifier.js    # Core verifyEmail() and getDidYouMean()
├── utils/
│   ├── syntaxValidator.js  # RFC-compliant email syntax checks
│   ├── dnsLookup.js        # DNS MX record resolver
│   ├── smtpChecker.js      # Raw TCP SMTP handshake
│   └── levenshtein.js      # Edit-distance algorithm
├── tests/
│   └── emailVerifier.test.js  # Jest test suite (20+ test cases)
├── package.json
└── README.md
```

---

## Setup

```bash
# Install dependencies
npm install

# Run tests
npm test

# Run demo
node src/index.js
```

---

## API

### `verifyEmail(email)`

Performs full verification — syntax → DNS MX → SMTP RCPT TO.

```js
const { verifyEmail } = require('./src/emailVerifier');

const result = await verifyEmail('user@example.com');
console.log(result);
```

**Returns:**
```json
{
  "email": "user@example.com",
  "result": "valid",
  "resultcode": 1,
  "subresult": "mailbox_exists",
  "domain": "example.com",
  "mxRecords": ["mx1.example.com"],
  "didyoumean": null,
  "executiontime": 1.243,
  "error": null,
  "timestamp": "2026-02-11T10:30:00.000Z"
}
```

| `result`  | `resultcode` | Meaning                             |
|-----------|-------------|-------------------------------------|
| `valid`   | `1`         | Mailbox confirmed to exist          |
| `unknown` | `3`         | Could not confirm (greylisted, timeout, etc.) |
| `invalid` | `6`         | Mailbox does not exist or domain is bad |

---

### `getDidYouMean(email)`

Checks whether the domain part of the email looks like a common typo. Uses a hand-crafted dictionary first, then falls back to Levenshtein fuzzy matching (edit distance ≤ 2) against a list of popular domains.

```js
const { getDidYouMean } = require('./src/emailVerifier');

getDidYouMean('user@gmial.com');   // → 'user@gmail.com'
getDidYouMean('user@gmail.com');   // → null
```

---

## How It Works

### Part 1 — Core Verification

1. **Syntax validation** (`utils/syntaxValidator.js`)  
   Checks length limits (RFC 5321), single `@`, local-part characters, double dots, domain format.

2. **DNS MX lookup** (`utils/dnsLookup.js`)  
   Calls `dns.promises.resolveMx()` and sorts records by priority.

3. **SMTP handshake** (`utils/smtpChecker.js`)  
   Opens a raw TCP socket on port 25, exchanges:
   ```
   → HELO verifier.local
   → MAIL FROM:<verify@verifier.local>
   → RCPT TO:<target@domain.com>
   → QUIT
   ```
   The server's 3-digit response to `RCPT TO` determines the verdict:
   - `2xx` → **valid**
   - `4xx` (450/451/452) → **unknown** (greylisted / temporary failure)
   - `5xx` (550/551/553/554) → **invalid**

   If the primary MX is unreachable the module tries each MX record in priority order.

### Part 2 — Typo Detection

`getDidYouMean()` first checks a hand-crafted dictionary of known misspellings (`gmial.com`, `hotmial.com`, etc.). If there is no direct hit, it computes the Levenshtein distance between the supplied domain and every domain in a list of popular providers, suggesting the closest match when the edit distance is ≤ 2.

The `verifyEmail()` function calls `getDidYouMean()` *before* performing any network I/O. If a typo is detected the function returns immediately with `result: "invalid"` and `subresult: "typo_detected"`, avoiding unnecessary DNS and SMTP calls.

### Part 3 — Tests

Tests are written with **Jest** and use `jest.mock()` to replace both `dns.promises.resolveMx` and the `checkSmtp` function, so no live network access is needed.

```bash
npm test -- --coverage
```

Test categories covered:
- Levenshtein distance algorithm correctness
- Syntax validation — valid & invalid formats
- SMTP code interpretation (250 / 450 / 550 / 554)
- `getDidYouMean()` — all common typos + no-change cases
- `verifyEmail()` — null / undefined / empty / too-long / multiple-`@`
- DNS failures (ENOTFOUND, ENODATA, empty MX list)
- SMTP results (valid, 550 invalid, 450 unknown, connection timeout)
- MX fallback (tries next record on connection error)
- Result object shape and field types

---

## Design Decisions

- **No third-party runtime dependencies** — only Node.js built-ins (`dns`, `net`) are used at runtime. `jest` is a dev dependency only.
- **Incremental bail-out** — typo check happens before DNS; DNS before SMTP. This minimises unnecessary I/O.
- **Multi-MX fallback** — the module tries MX records in priority order so temporary outages on the primary server don't cause false unknowns.
- **Strict timeouts** — a 10-second connect timeout and a 15-second response timeout prevent the module from hanging indefinitely.
- **Clean separation** — each concern (syntax, DNS, SMTP, Levenshtein) lives in its own focused utility file, making the code easy to test and extend.
