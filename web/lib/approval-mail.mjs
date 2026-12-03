import nodemailer from "nodemailer";

const SAFE_TRANSPORT_CODES = new Set([
  "EAUTH",
  "ECONNECTION",
  "ECONNREFUSED",
  "EENVELOPE",
  "EHOSTUNREACH",
  "ENOTFOUND",
  "ESOCKET",
  "ESOCKETTIMEDOUT",
  "ETIMEDOUT",
]);

function createDeliveryError(code) {
  const error = new Error("Approval email could not be delivered.");
  error.code = code;
  return error;
}

function escapeHtml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function createApprovalMailer({
  env = process.env,
  createTransport = nodemailer.createTransport,
} = {}) {
  let transport;

  return async function sendApprovalEmail({
    to,
    setupLink,
    expiresAt,
    eventId,
    appBaseUrl,
  }) {
    const port = Number(env.SMTP_PORT);
    if (
      !env.SMTP_HOST ||
      !env.SMTP_USER ||
      !env.SMTP_PASSWORD ||
      !env.SMTP_FROM ||
      !Number.isInteger(port) ||
      port < 1 ||
      port > 65535
    ) {
      throw createDeliveryError("smtp_not_configured");
    }

    if (!transport) {
      transport = createTransport({
        host: env.SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASSWORD,
        },
      });
    }

    const expiryText = new Date(expiresAt).toUTCString();
    const safeLink = escapeHtml(setupLink);
    const hostname = new URL(appBaseUrl).hostname;
    const info = await transport.sendMail({
      from: env.SMTP_FROM,
      to,
      subject: "Your Hope, Inc. account has been approved",
      messageId: `<approval-${eventId}@${hostname}>`,
      text: [
        "Your Hope, Inc. account has been approved.",
        "",
        "Use this one-time link to set an application password. Google sign-in remains available without it:",
        setupLink,
        "",
        `The link expires at ${expiryText} and can only be used once.`,
        "If it expires, contact a Superadmin to request another link.",
      ].join("\n"),
      html: [
        "<p>Your Hope, Inc. account has been approved.</p>",
        `<p><a href="${safeLink}">Set your password</a></p>`,
        "<p>Google sign-in remains available without setting an application password.</p>",
        `<p>This one-time link expires at ${escapeHtml(expiryText)} and can only be used once.</p>`,
        "<p>If it expires, contact a Superadmin to request another link.</p>",
      ].join(""),
    });

    const accepted = Array.isArray(info.accepted)
      ? info.accepted.some(
          (address) => String(address).toLowerCase() === to.toLowerCase()
        )
      : false;
    if (!accepted) {
      throw createDeliveryError("recipient_not_accepted");
    }

    return { accepted: true };
  };
}

export function getSafeApprovalMailErrorCode(error) {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : null;
  if (typeof code !== "string") return "delivery_failed";
  if (code === "smtp_not_configured" || code === "recipient_not_accepted") {
    return code;
  }
  return SAFE_TRANSPORT_CODES.has(code) ? code : "delivery_failed";
}

export const sendApprovalEmail = createApprovalMailer();
