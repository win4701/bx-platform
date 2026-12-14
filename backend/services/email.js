
"use strict";

/**
 * BLOXIO EMAIL SERVICE
 * Direct email delivery using Nodemailer.
 *
 * Required environment variables:
 * SMTP_HOST
 * SMTP_PORT
 * SMTP_USER
 * SMTP_PASS
 * EMAIL_FROM (optional; defaults to SMTP_USER)
 */

const nodemailer = require("nodemailer");

let transporter = null;

const EMAIL_CONFIG = {
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  user: process.env.SMTP_USER,
  pass: process.env.SMTP_PASS,
  from: process.env.EMAIL_FROM || process.env.SMTP_USER
};

// ============================================================
// VALIDATION
// ============================================================

function validateConfig() {
  const { host, port, user, pass, from } = EMAIL_CONFIG;

  if (!host || typeof host !== "string") {
    throw new Error("SMTP_HOST is not configured");
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port");
  }

  if (!user || !pass || !from) {
    throw new Error("SMTP credentials or sender are missing");
  }
}

function validateRecipient(to) {
  if (typeof to !== "string" || !to.trim()) {
    throw new TypeError("A valid recipient email is required");
  }

  const email = to.trim();

  if (
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw new TypeError("Invalid recipient email address");
  }

  return email;
}

function normalizeData(data = {}) {
  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data)
  ) {
    throw new TypeError("Email template data must be an object");
  }

  return data;
}

// ============================================================
// TRANSPORTER
// ============================================================

function getTransporter() {
  if (transporter) return transporter;

  validateConfig();

  transporter = nodemailer.createTransport({
    host: EMAIL_CONFIG.host,
    port: EMAIL_CONFIG.port,
    secure: EMAIL_CONFIG.port === 465,
    auth: {
      user: EMAIL_CONFIG.user,
      pass: EMAIL_CONFIG.pass
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    pool: true,
    maxConnections: 5,
    maxMessages: 100
  });

  return transporter;
}

// ============================================================
// HTML ESCAPING
// ============================================================

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

// ============================================================
// URL VALIDATION
// ============================================================

function validateHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError("Verification URL is required");
  }

  let parsed;

  try {
    parsed = new URL(value);
  } catch {
    throw new TypeError("Invalid verification URL");
  }

  if (!["https:", "http:"].includes(parsed.protocol)) {
    throw new TypeError("Verification URL must use HTTP or HTTPS");
  }

  return parsed.href;
}

// ============================================================
// EMAIL TEMPLATES
// ============================================================

function renderTemplate(type, data = {}) {
  data = normalizeData(data);

  switch (type) {
    case "verification": {
      const verificationUrl = validateHttpUrl(data.verificationUrl);
      const safeUrl = escapeHtml(verificationUrl);

      return {
        subject: "Verify your BLOXIO email address",
        html: `
          <div style="font-family:Arial,sans-serif;background:#071a16;color:#f5f5f5;padding:32px;border-radius:16px">
            <h2 style="color:#d9b43b">Verify your email</h2>
            <p>Confirm your email address to secure your BLOXIO account.</p>
            <p>
              <a href="${safeUrl}"
                 style="display:inline-block;background:#d9b43b;color:#101610;padding:13px 22px;border-radius:10px;text-decoration:none;font-weight:bold">
                Verify email
              </a>
            </p>
            <p>If the button does not work, open this link:</p>
            <p style="word-break:break-all">${safeUrl}</p>
            <small>
              This link expires in 30 minutes and can only be used once.
              If you did not create this account, ignore this message.
            </small>
          </div>
        `,
        text: `Verify your BLOXIO email address:\n${verificationUrl}\n\nThis link expires in 30 minutes and can only be used once.`
      };
    }

    case "welcome":
      return {
        subject: "Welcome to BLOXIO",
        html: `
          <div style="font-family:Arial,sans-serif">
            <h2>Welcome to BLOXIO</h2>
            <p>Your account has been created successfully.</p>
          </div>
        `,
        text: "Welcome to BLOXIO. Your account has been created successfully."
      };

    case "deposit": {
      const amount = escapeHtml(data.amount);

      return {
        subject: "BLOXIO Deposit Confirmed",
        html: `
          <div style="font-family:Arial,sans-serif">
            <h3>Deposit Successful</h3>
            <p>Amount: ${amount}</p>
          </div>
        `,
        text: `Deposit successful. Amount: ${String(data.amount ?? "")}`
      };
    }

    case "withdraw": {
      const amount = escapeHtml(data.amount);

      return {
        subject: "BLOXIO Withdrawal Request",
        html: `
          <div style="font-family:Arial,sans-serif">
            <p>Your withdrawal request of ${amount} is being processed.</p>
          </div>
        `,
        text: `Your withdrawal request of ${String(data.amount ?? "")} is being processed.`
      };
    }

    default: {
      const message = String(data.message ?? "You have a new notification.");

      return {
        subject: "BLOXIO Notification",
        html: `<div style="font-family:Arial,sans-serif"><p>${escapeHtml(message)}</p></div>`,
        text: message
      };
    }
  }
}

// ============================================================
// SEND RAW EMAIL
// ============================================================

async function sendRaw({ to, subject, html, text }) {
  const recipient = validateRecipient(to);

  if (typeof subject !== "string" || !subject.trim()) {
    throw new TypeError("Email subject is required");
  }

  if (typeof html !== "string" || !html.trim()) {
    throw new TypeError("Email HTML content is required");
  }

  const mailer = getTransporter();

  return mailer.sendMail({
    from: EMAIL_CONFIG.from,
    to: recipient,
    subject: subject.trim(),
    html,
    ...(typeof text === "string" && text.trim() ? { text } : {})
  });
}

// ============================================================
// PUBLIC SEND API
// ============================================================

async function send(type, to, data = {}) {
  if (typeof type !== "string" || !type.trim()) {
    throw new TypeError("Email type is required");
  }

  const template = renderTemplate(type, data);

  return sendRaw({
    to,
    subject: template.subject,
    html: template.html,
    text: template.text
  });
}

// ============================================================
// QUEUE-COMPATIBLE PROCESSOR
// Can be called by a worker after email_send is registered.
// ============================================================

async function process(job) {
  if (!job || !job.data || typeof job.data !== "object") {
    throw new TypeError("Invalid email job");
  }

  const { type, to, data = {} } = job.data;
  const result = await send(type, to, data);

  console.info("[BLOXIO EMAIL] Email sent", {
    messageId: result.messageId,
    type
  });

  return {
    success: true,
    messageId: result.messageId
  };
}

// ============================================================
// SHUTDOWN
// ============================================================

async function close() {
  if (!transporter) return;

  transporter.close();
  transporter = null;
}

// ============================================================
// EXPORTS
// ============================================================

module.exports = {
  send,
  sendRaw,
  process,
  renderTemplate,
  escapeHtml,
  close
};
