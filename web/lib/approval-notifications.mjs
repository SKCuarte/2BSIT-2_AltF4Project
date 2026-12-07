import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import {
  getSafeApprovalMailErrorCode,
  sendApprovalEmail,
  sendRejectionEmail,
} from "./approval-mail.mjs";

/**
 * @typedef {{
 *   event_id: string,
 *   app_user_id: string,
 *   event_type: "registration_approved" | "registration_rejected",
 *   first_name: string | null,
 *   email: string,
 *   status: "pending" | "retryable" | "sending" | "sent",
 *   attempts: number,
 *   next_attempt_at: string,
 *   last_error_code: string | null,
 *   can_retry: boolean
 * }} ApprovalNotificationRecord
 */

function getTokenSecret(value = process.env.APPROVAL_SETUP_TOKEN_SECRET) {
  return typeof value === "string" && Buffer.byteLength(value, "utf8") >= 32
    ? value
    : null;
}

function rpcCode(error) {
  return typeof error?.code === "string" &&
    /^[A-Za-z0-9_-]{1,64}$/.test(error.code)
    ? error.code
    : "rpc_failed";
}

// Safe diagnostics: constraint name and a redacted, truncated message. Row
// details/hints are omitted because they can echo recipient emails or keys.
export function rpcDiagnostics(error) {
  const message =
    typeof error?.message === "string"
      ? error.message
          .replace(/[^\s"']*@[^\s"']*/g, "[redacted]")
          .replace(/\b[0-9a-fA-F]{32,}\b/g, "[redacted]")
          .slice(0, 200)
      : undefined;
  const named = message?.match(/constraint "([A-Za-z0-9_]{1,63})"/);
  const constraint =
    typeof error?.constraint === "string" &&
    /^[A-Za-z0-9_]{1,63}$/.test(error.constraint)
      ? error.constraint
      : named?.[1];
  return { constraint, message };
}

function rpcRow(data) {
  return Array.isArray(data) ? data[0] ?? null : data;
}

export function deriveApprovalSetupToken(eventId, generation, secret) {
  return `${eventId}.${generation}.${createHmac("sha256", secret)
    .update(`hope-approval-setup:v1:${eventId}:${generation}`)
    .digest("base64url")}`;
}

export function hashApprovalSetupToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function isEqualDigestHex(first, second) {
  if (
    typeof first !== "string" ||
    typeof second !== "string" ||
    !/^[0-9a-f]{64}$/.test(first) ||
    !/^[0-9a-f]{64}$/.test(second)
  ) {
    return false;
  }
  return timingSafeEqual(Buffer.from(first, "hex"), Buffer.from(second, "hex"));
}

export function parseApprovalSetupToken(value) {
  if (typeof value !== "string" || value.length > 256) return null;
  const match = value.match(
    /^([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(0|[1-9]\d{0,8})\.([A-Za-z0-9_-]{43})$/i
  );
  if (!match) return null;
  const generation = Number(match[2]);
  if (!Number.isSafeInteger(generation)) return null;
  return { eventId: match[1], generation };
}

export function createApprovalSetupLink(baseUrl, token) {
  if (!baseUrl || typeof token !== "string") return null;
  try {
    const base = new URL(baseUrl);
    const isLocalHttp =
      base.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
    if (
      base.username ||
      base.password ||
      base.pathname !== "/" ||
      base.search ||
      base.hash ||
      (base.protocol !== "https:" && !isLocalHttp)
    ) {
      return null;
    }

    const link = new URL("/set-password", base);
    link.hash = new URLSearchParams({ setup_token: token }).toString();
    return link.toString();
  } catch {
    return null;
  }
}

export async function createApprovalNotificationJob(
  admin,
  appUserId,
  { tokenSecret, createEventId = randomUUID } = {}
) {
  const secret = getTokenSecret(tokenSecret);
  if (!secret) return { status: "unavailable", code: "setup_secret_missing" };

  const eventId = createEventId();
  const token = deriveApprovalSetupToken(eventId, 0, secret);
  let result;
  try {
    result = await admin.rpc("approve_user_registration_with_notification", {
      p_app_user_id: String(appUserId),
      p_event_id: eventId,
      p_token_hash_hex: hashApprovalSetupToken(token),
    });
  } catch {
    return { status: "unavailable", code: "approval_rpc_failed" };
  }

  if (result.error) {
    return {
      status: "unavailable",
      code: rpcCode(result.error),
      diagnostics: rpcDiagnostics(result.error),
    };
  }
  const approval = rpcRow(result.data);
  if (!approval) return { status: "conflict" };
  if (approval.event_id !== eventId) {
    return { status: "unavailable", code: "unexpected_approval_result" };
  }

  return {
    status: "ok",
    approvalStatus: "Approved",
    wasBlocked: approval.was_blocked === true,
    eventId,
  };
}

export async function createRegistrationRejectionNotificationJob(
  admin,
  appUserId,
  { createEventId = randomUUID } = {}
) {
  const eventId = createEventId();
  let result;
  try {
    result = await admin.rpc("reject_user_registration_with_notification", {
      p_app_user_id: String(appUserId),
      p_event_id: eventId,
    });
  } catch {
    return { status: "unavailable", code: "rejection_rpc_failed" };
  }

  if (result.error) {
    return {
      status: "unavailable",
      code: rpcCode(result.error),
      diagnostics: rpcDiagnostics(result.error),
    };
  }
  const rejection = rpcRow(result.data);
  if (!rejection) return { status: "conflict" };
  if (rejection.event_id !== eventId) {
    return { status: "unavailable", code: "unexpected_rejection_result" };
  }

  return {
    status: "ok",
    approvalStatus: "Rejected",
    wasBlocked: rejection.was_blocked === true,
    eventId,
  };
}

/** @returns {Promise<{ status: "pending" | "retryable", code: string }>} */
async function recordDeliveryFailure(admin, eventId, leaseId, errorCode) {
  let result;
  try {
    result = await admin.rpc("fail_approval_notification", {
      p_event_id: eventId,
      p_lease_id: leaseId,
      p_error_code: errorCode,
    });
  } catch {
    return { status: "pending", code: "retry_state_unavailable" };
  }
  if (result.error || result.data !== true) {
    return { status: "pending", code: "retry_state_unavailable" };
  }
  return { status: "retryable", code: errorCode };
}

/**
 * @returns {Promise<
 *   | { status: "pending" | "retryable", code: string }
 *   | { status: "sent" }
 * >}
 */
export async function dispatchRegistrationNotification(
  admin,
  eventId,
  {
    tokenSecret,
    appBaseUrl = process.env.APP_BASE_URL,
    sendEmail = sendApprovalEmail,
    sendRejection = sendRejectionEmail,
  } = {}
) {
  let claimResult;
  try {
    claimResult = await admin.rpc("claim_registration_notification", {
      p_event_id: eventId,
    });
  } catch {
    return { status: "pending", code: "notification_claim_unavailable" };
  }
  if (claimResult.error) {
    return {
      status: "pending",
      code: rpcCode(claimResult.error),
    };
  }

  const job = rpcRow(claimResult.data);
  if (!job) return { status: "pending", code: "notification_not_claimed" };
  const leaseId = job.lease_id;
  if (
    !["registration_approved", "registration_rejected"].includes(job.event_type) ||
    typeof leaseId !== "string" ||
    typeof job.email !== "string"
  ) {
    return { status: "pending", code: "invalid_notification_claim" };
  }

  try {
    if (job.event_type === "registration_approved") {
      if (
        !Number.isInteger(job.generation) ||
        typeof job.needs_rotation !== "boolean" ||
        typeof job.expires_at !== "string" ||
        typeof job.token_hash_hex !== "string"
      ) {
        return recordDeliveryFailure(
          admin,
          eventId,
          leaseId,
          "invalid_approval_notification_claim"
        );
      }
      const secret = getTokenSecret(tokenSecret);
      if (!secret) {
        return recordDeliveryFailure(
          admin,
          eventId,
          leaseId,
          "setup_secret_missing"
        );
      }

      let generation = job.generation;
      let expiresAt = new Date(job.expires_at);
      let token = deriveApprovalSetupToken(eventId, generation, secret);
      let tokenHash = hashApprovalSetupToken(token);

      if (job.needs_rotation) {
        const nextGeneration = generation + 1;
        token = deriveApprovalSetupToken(eventId, nextGeneration, secret);
        tokenHash = hashApprovalSetupToken(token);
        const rotated = await admin.rpc("rotate_expired_approval_setup_token", {
          p_event_id: eventId,
          p_lease_id: leaseId,
          p_expected_generation: generation,
          p_token_hash_hex: tokenHash,
        });
        if (rotated.error || typeof rotated.data !== "string") {
          return recordDeliveryFailure(
            admin,
            eventId,
            leaseId,
            "setup_token_rotation_failed"
          );
        }
        expiresAt = new Date(rotated.data);
        if (!Number.isFinite(expiresAt.getTime())) {
          return recordDeliveryFailure(
            admin,
            eventId,
            leaseId,
            "setup_token_rotation_failed"
          );
        }
        generation = nextGeneration;
      } else if (!isEqualDigestHex(tokenHash, job.token_hash_hex)) {
        return recordDeliveryFailure(
          admin,
          eventId,
          leaseId,
          "setup_secret_mismatch"
        );
      }

      const setupLink = createApprovalSetupLink(appBaseUrl, token);
      if (!setupLink) {
        return recordDeliveryFailure(
          admin,
          eventId,
          leaseId,
          "app_url_not_configured"
        );
      }

      await sendEmail({
        to: job.email,
        setupLink,
        expiresAt: expiresAt.toISOString(),
        eventId,
        appBaseUrl,
      });
    } else {
      await sendRejection({
        to: job.email,
        eventId,
        appBaseUrl,
      });
    }
  } catch (error) {
    return recordDeliveryFailure(
      admin,
      eventId,
      leaseId,
      getSafeApprovalMailErrorCode(error)
    );
  }

  let completed;
  try {
    completed = await admin.rpc("complete_approval_notification", {
      p_event_id: eventId,
      p_lease_id: leaseId,
    });
  } catch {
    return { status: "pending", code: "delivery_state_unavailable" };
  }
  if (completed.error || completed.data !== true) {
    return { status: "pending", code: "delivery_state_unavailable" };
  }
  return { status: "sent" };
}

export async function dispatchApprovalNotification(admin, eventId, options) {
  return dispatchRegistrationNotification(admin, eventId, options);
}

/**
 * @returns {Promise<
 *   | { status: "ok", notifications: ApprovalNotificationRecord[] }
 *   | { status: "unavailable", code: string }
 * >}
 */
export async function listRetryableRegistrationNotifications(
  admin,
  { limit = 100 } = {}
) {
  const boundedLimit = Number.isFinite(limit)
    ? Math.max(1, Math.min(100, Math.trunc(limit)))
    : 100;
  let result;
  try {
    result = await admin.rpc("list_retryable_registration_notifications", {
      p_limit: boundedLimit,
    });
  } catch {
    return { status: "unavailable", code: "notification_list_failed" };
  }
  if (result.error) {
    return { status: "unavailable", code: rpcCode(result.error) };
  }
  if (
    !Array.isArray(result.data) ||
    !result.data.every(
      (notification) =>
        notification &&
        typeof notification.event_id === "string" &&
        typeof notification.app_user_id === "string" &&
        ["registration_approved", "registration_rejected"].includes(
          notification.event_type
        ) &&
        (typeof notification.first_name === "string" ||
          notification.first_name === null) &&
        typeof notification.email === "string" &&
        ["pending", "retryable", "sending", "sent"].includes(
          notification.status
        ) &&
        Number.isInteger(notification.attempts) &&
        typeof notification.next_attempt_at === "string" &&
        (typeof notification.last_error_code === "string" ||
          notification.last_error_code === null) &&
        typeof notification.can_retry === "boolean"
    )
  ) {
    return { status: "unavailable", code: "unexpected_notification_list" };
  }
  return { status: "ok", notifications: result.data };
}

export async function listRetryableApprovalNotifications(admin) {
  return listRetryableRegistrationNotifications(admin);
}

export async function processDueRegistrationNotifications(admin, options = {}) {
  const listed = await listRetryableRegistrationNotifications(admin, {
    limit: options.limit ?? 100,
  });
  if (listed.status !== "ok") return listed;

  const due = listed.notifications.filter((notification) => notification.can_retry);
  const counts = { attempted: due.length, sent: 0, pending: 0, retryable: 0 };

  for (const notification of due) {
    let delivery;
    try {
      delivery = await dispatchRegistrationNotification(
        admin,
        notification.event_id,
        options
      );
    } catch {
      counts.pending += 1;
      continue;
    }

    if (delivery.status === "sent") counts.sent += 1;
    else if (delivery.status === "retryable") counts.retryable += 1;
    else counts.pending += 1;
  }

  return {
    status: "ok",
    scanned: listed.notifications.length,
    ...counts,
  };
}
export async function inspectApprovalSetupToken(
  admin,
  rawToken,
  { tokenSecret, now = Date.now } = {}
) {
  const parsed = parseApprovalSetupToken(rawToken);
  const secret = getTokenSecret(tokenSecret);
  if (!parsed || !secret) return { status: "invalid" };

  let result;
  try {
    result = await admin.rpc("get_approval_setup_token", {
      p_event_id: parsed.eventId,
    });
  } catch {
    return { status: "unavailable", code: "setup_token_lookup_failed" };
  }
  if (result.error) {
    return { status: "unavailable", code: rpcCode(result.error) };
  }

  const token = rpcRow(result.data);
  if (
    !token ||
    token.generation !== parsed.generation ||
    token.used_at ||
    token.revoked_at ||
    !Number.isFinite(Date.parse(token.expires_at)) ||
    Date.parse(token.expires_at) <= now() ||
    token.status !== "Active" ||
    token.approval_status !== "Approved" ||
    token.is_blocked !== false
  ) {
    return { status: "invalid" };
  }

  const expectedToken = deriveApprovalSetupToken(
    parsed.eventId,
    parsed.generation,
    secret
  );
  if (
    !isEqualDigestHex(hashApprovalSetupToken(rawToken), token.token_hash_hex) ||
    !timingSafeEqual(Buffer.from(rawToken), Buffer.from(expectedToken))
  ) {
    return { status: "invalid" };
  }

  if (token.redemption_reservation_id || token.redemption_started_at) {
    return { status: "in_progress" };
  }

  return {
    status: "ok",
    eventId: parsed.eventId,
    generation: parsed.generation,
    tokenHashHex: token.token_hash_hex,
    authUserId: token.auth_user_id,
  };
}

export async function redeemApprovalSetupToken(
  admin,
  inspectedToken,
  reservationId = randomUUID()
) {
  if (
    inspectedToken?.status !== "ok" ||
    typeof inspectedToken.eventId !== "string" ||
    typeof inspectedToken.authUserId !== "string" ||
    typeof inspectedToken.tokenHashHex !== "string"
  ) {
    return { status: "invalid" };
  }

  let result;
  try {
    result = await admin.rpc("redeem_approval_setup_token", {
      p_event_id: inspectedToken.eventId,
      p_generation: inspectedToken.generation,
      p_token_hash_hex: inspectedToken.tokenHashHex,
      p_reservation_id: reservationId,
    });
  } catch {
    const cancelled = await cancelUnstartedApprovalSetupRedemption(
      admin,
      inspectedToken.eventId,
      reservationId
    );
    return {
      status: "unavailable",
      code: cancelled
        ? "setup_token_redeem_failed"
        : "setup_redemption_recovery_required",
    };
  }
  if (result.error) {
    const cancelled = await cancelUnstartedApprovalSetupRedemption(
      admin,
      inspectedToken.eventId,
      reservationId
    );
    return {
      status: "unavailable",
      code: cancelled
        ? rpcCode(result.error)
        : "setup_redemption_recovery_required",
    };
  }
  const redemption = rpcRow(result.data);
  if (
    !redemption ||
    redemption.auth_user_id !== inspectedToken.authUserId ||
    redemption.reservation_id !== reservationId
  ) {
    if (redemption) {
      const cancelled = await cancelUnstartedApprovalSetupRedemption(
        admin,
        inspectedToken.eventId,
        reservationId
      );
      if (!cancelled) {
        return {
          status: "unavailable",
          code: "setup_redemption_recovery_required",
        };
      }
    }
    return { status: "invalid" };
  }
  return {
    status: "ok",
    authUserId: redemption.auth_user_id,
    reservationId,
  };
}

async function cancelUnstartedApprovalSetupRedemption(
  admin,
  eventId,
  reservationId
) {
  try {
    const result = await admin.rpc("cancel_approval_setup_redemption", {
      p_event_id: eventId,
      p_reservation_id: reservationId,
    });
    return !result.error;
  } catch {
    return false;
  }
}

export async function completeApprovalSetupRedemption(
  admin,
  eventId,
  reservationId
) {
  let result;
  try {
    result = await admin.rpc("complete_approval_setup_redemption", {
      p_event_id: eventId,
      p_reservation_id: reservationId,
    });
  } catch {
    return { status: "unavailable", code: "setup_token_completion_failed" };
  }
  if (result.error) {
    return { status: "unavailable", code: rpcCode(result.error) };
  }
  return result.data === true
    ? { status: "ok" }
    : { status: "conflict", code: "setup_token_completion_conflict" };
}

export async function hasApprovalSetupToken(admin, authUserId) {
  let result;
  try {
    result = await admin.rpc("has_approval_setup_token", {
      p_auth_user_id: authUserId,
    });
  } catch {
    return { status: "unavailable", code: "setup_token_policy_failed" };
  }
  if (result.error) {
    return { status: "unavailable", code: rpcCode(result.error) };
  }
  if (typeof result.data !== "boolean") {
    return { status: "unavailable", code: "unexpected_setup_token_policy" };
  }
  return { status: "ok", hasToken: result.data };
}
