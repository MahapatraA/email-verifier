const net = require("net");

const SMTP_PORT = 25;
const CONNECT_TIMEOUT_MS = 10_000;
const RESPONSE_TIMEOUT_MS = 15_000;
const HELO_DOMAIN = "verifier.local";

function interpretSmtpCode(code) {
  if (code >= 200 && code < 300) {
    return { result: "valid", resultcode: 1, subresult: "mailbox_exists" };
  }
  if (code === 450 || code === 451 || code === 452) {
    return { result: "unknown", resultcode: 3, subresult: "greylisted" };
  }
  if (code === 550 || code === 551 || code === 553) {
    return { result: "invalid", resultcode: 6, subresult: "mailbox_does_not_exist" };
  }
  if (code === 554) {
    return { result: "invalid", resultcode: 6, subresult: "mailbox_does_not_exist" };
  }
  if (code >= 400 && code < 500) {
    return { result: "unknown", resultcode: 3, subresult: "temporary_failure" };
  }
  if (code >= 500 && code < 600) {
    return { result: "invalid", resultcode: 6, subresult: "mailbox_does_not_exist" };
  }
  return { result: "unknown", resultcode: 3, subresult: "unexpected_response" };
}

function checkSmtp(mxHost, email) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let buffer = "";
    let stage = "connect";
    let settled = false;

    function send(line) {
      socket.write(line + "\r\n");
    }

    function finish(result) {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    }

    const connectTimer = setTimeout(() => {
      finish({ result: "unknown", resultcode: 3, subresult: "connection_timeout" });
    }, CONNECT_TIMEOUT_MS);

    let responseTimer = null;
    function resetResponseTimer() {
      clearTimeout(responseTimer);
      responseTimer = setTimeout(() => {
        finish({ result: "unknown", resultcode: 3, subresult: "response_timeout" });
      }, RESPONSE_TIMEOUT_MS);
    }

    socket.on("error", (err) => {
      clearTimeout(connectTimer);
      clearTimeout(responseTimer);
      const subresult =
        err.code === "ECONNREFUSED" ? "connection_refused" : "connection_error";
      finish({ result: "unknown", resultcode: 3, subresult, error: err.message });
    });

    socket.on("connect", () => {
      clearTimeout(connectTimer);
      stage = "banner";
      resetResponseTimer();
    });

    socket.on("data", (chunk) => {
      resetResponseTimer();
      buffer += chunk.toString();

      const lines = buffer.split("\r\n");
      buffer = lines.pop();

      for (const line of lines) {
        if (!line) continue;

        const isFinalLine = /^\d{3} /.test(line);
        if (!isFinalLine) continue;

        const code = parseInt(line.substring(0, 3), 10);

        switch (stage) {
          case "banner":
            if (code === 220) {
              stage = "helo";
              send(`HELO ${HELO_DOMAIN}`);
            } else {
              finish({ result: "unknown", resultcode: 3, subresult: "bad_banner" });
            }
            break;

          case "helo":
            if (code === 250) {
              stage = "mail_from";
              send(`MAIL FROM:<verify@${HELO_DOMAIN}>`);
            } else {
              finish({ result: "unknown", resultcode: 3, subresult: "helo_rejected" });
            }
            break;

          case "mail_from":
            if (code === 250) {
              stage = "rcpt_to";
              send(`RCPT TO:<${email}>`);
            } else {
              finish({ result: "unknown", resultcode: 3, subresult: "mail_from_rejected" });
            }
            break;

          case "rcpt_to": {
            const interpretation = interpretSmtpCode(code);
            stage = "quit";
            send("QUIT");
            finish(interpretation);
            break;
          }

          case "quit":
            break;

          default:
            finish({ result: "unknown", resultcode: 3, subresult: "unexpected_stage" });
        }
      }
    });

    socket.connect(SMTP_PORT, mxHost);
  });
}

module.exports = { checkSmtp, interpretSmtpCode };