"use strict";

const { verifyEmail, getDidYouMean } = require("./emailVerifier");

const samples = [
  "user@gmial.com",
  "user@yahooo.com",
  "invalid-email",
  "double@@at.com",
  "",
  "valid@example.com",
];

(async () => {
  console.log("=".repeat(60));
  console.log("  Email Verification Module — Demo");
  console.log("=".repeat(60));

  for (const email of samples) {
    console.log(`\nChecking: "${email}"`);
    const result = await verifyEmail(email);
    console.log(JSON.stringify(result, null, 2));
  }
})();
