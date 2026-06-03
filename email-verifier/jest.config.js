/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  testMatch: ["**/tests/**/*.test.js"],
  collectCoverageFrom: [
    "src/**/*.js",
    "utils/**/*.js",
    "routes/**/*.js",
    "!src/index.js",
    "!utils/smtpChecker.js",
    "!utils/dnsLookup.js", 
  ],
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 90,
      lines: 90,
      statements: 90,
    },
  },
  coverageReporters: ["text", "lcov"],
  verbose: true,
};
