const dns = require("dns").promises;

async function getMxRecords(domain) {
  const records = await dns.resolveMx(domain);

  records.sort((a, b) => a.priority - b.priority);

  return records.map((r) => r.exchange);
}

module.exports = { getMxRecords };