import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createApprovalNotificationJob,
  createApprovalSetupLink,
  createRegistrationRejectionNotificationJob,
  deriveApprovalSetupToken,
  dispatchApprovalNotification,
  dispatchRegistrationNotification,
  hashApprovalSetupToken,
  inspectApprovalSetupToken,
  isEqualDigestHex,
  processDueRegistrationNotifications,
  parseApprovalSetupToken,
  redeemApprovalSetupToken,
  rpcDiagnostics,
} from "./approval-notifications.mjs";
import {
  createApprovalMailer,
  createRejectionMailer,
  getSafeApprovalMailErrorCode,
} from "./approval-mail.mjs";

const eventId = "371ce88b-35f6-4bbc-a174-e6c29cfedd44";
const secret = "test-approval-secret-for-unit-tests";

test("approval RPC failures expose the constraint name without row details or emails", async () => {
  const error = {
    code: "23505",
    message: 'duplicate key value violates unique constraint "approval_setup_token_app_user_id_key"',
    details: "Key (app_user_id)=(12) already exists.",
  };
  for (const run of [
    () => createApprovalNotificationJob({ rpc: async () => ({ error }) }, "12", { tokenSecret: secret }),
    () => createRegistrationRejectionNotificationJob({ rpc: async () => ({ error }) }, "12"),
  ]) {
    const result = await run();
    assert.equal(result.code, "23505");
    assert.deepEqual(result.diagnostics, {
      constraint: "approval_setup_token_app_user_id_key",
      message: error.message,
    });
    assert.doesNotMatch(JSON.stringify(result), /already exists/);
  }
  const redacted = rpcDiagnostics({ message: "bad user@example.com token " + "a".repeat(64) });
  assert.doesNotMatch(redacted.message, /@|a{32}/);
});

function makeNotificationEvent(index, eventType) {
  const suffix = String(index).padStart(12, "0");
  return {
    event_id: `371ce88b-35f6-4bbc-a174-${suffix}`,
    app_user_id: String(index),
    event_type: eventType,
    first_name: `Applicant ${index}`,
    email: `applicant-${index}@example.invalid`,
    status: "pending",
    attempts: 0,
    next_attempt_at: new Date().toISOString(),
    last_error_code: null,
    can_retry: true,
  };
}

function createOutboxHarness(events) {
  const rows = new Map(events.map((event) => [event.event_id, { ...event }]));
  const eventCountAtCreation = rows.size;
  const calls = [];
  let lease = 0;
  return {
    rows,
    calls,
    eventCountAtCreation,
    admin: {
      async rpc(name, args) {
        calls.push({ name, args });
        if (name === "list_retryable_registration_notifications") {
          return {
            data: [...rows.values()],
            error: null,
          };
        }
        const row = rows.get(args.p_event_id);
        if (name === "claim_registration_notification") {
          if (!row || !row.can_retry || row.status === "sending") {
            return { data: null, error: null };
          }
          row.status = "sending";
          row.can_retry = false;
          row.attempts += 1;
          row.lease_id = `lease-${++lease}`;
          return {
            data: {
              event_id: row.event_id,
              app_user_id: row.app_user_id,
              event_type: row.event_type,
              attempts: row.attempts,
              lease_id: row.lease_id,
              email: row.email,
              generation: row.event_type === "registration_approved" ? 0 : null,
              expires_at: row.event_type === "registration_approved"
                ? new Date(Date.now() + 60_000).toISOString()
                : null,
              needs_rotation: false,
              token_hash_hex: row.event_type === "registration_approved"
                ? hashApprovalSetupToken(
                    deriveApprovalSetupToken(row.event_id, 0, secret)
                  )
                : null,
            },
            error: null,
          };
        }
        if (name === "fail_approval_notification") {
          row.status = "retryable";
          row.can_retry = false;
          row.next_attempt_at = new Date(Date.now() + 120_000).toISOString();
          row.last_error_code = args.p_error_code;
          return { data: true, error: null };
        }
        if (name === "complete_approval_notification") {
          if (row.lease_id !== args.p_lease_id) {
            return { data: false, error: null };
          }
          row.status = "sent";
          row.can_retry = false;
          row.lease_id = null;
          return { data: true, error: null };
        }
        throw new Error(`Unexpected RPC: ${name}`);
      },
    },
  };
}

test("approval persists only a token digest with the atomic approval RPC", async () => {
  let call;
  const admin = {
    async rpc(name, args) {
      call = { name, args };
      return {
        data: { event_id: eventId, was_blocked: false },
        error: null,
      };
    },
  };

  const result = await createApprovalNotificationJob(admin, "789", {
    tokenSecret: secret,
    createEventId: () => eventId,
  });
  const rawToken = deriveApprovalSetupToken(eventId, 0, secret);

  assert.deepEqual(result, {
    status: "ok",
    approvalStatus: "Approved",
    wasBlocked: false,
    eventId,
  });
  assert.equal(call.name, "approve_user_registration_with_notification");
  assert.equal(call.args.p_app_user_id, "789");
  assert.equal(call.args.p_token_hash_hex, hashApprovalSetupToken(rawToken));
  assert.equal(JSON.stringify(call.args).includes(rawToken), false);
  assert.equal(Object.hasOwn(call.args, "token"), false);
  assert.equal(isEqualDigestHex(call.args.p_token_hash_hex, "not-a-digest"), false);
});

test("rejection event is created atomically without accepting a client recipient", async () => {
  const rejectedId = "a8052c33-244b-48ce-8c57-11a1b7519c48";
  let call;
  const result = await createRegistrationRejectionNotificationJob(
    {
      async rpc(name, args) {
        call = { name, args };
        return {
          data: { event_id: rejectedId, app_user_id: "789", was_blocked: false },
          error: null,
        };
      },
    },
    "789",
    { createEventId: () => rejectedId }
  );
  assert.deepEqual(result, {
    status: "ok",
    approvalStatus: "Rejected",
    wasBlocked: false,
    eventId: rejectedId,
  });
  assert.equal(call.name, "reject_user_registration_with_notification");
  assert.deepEqual(call.args, {
    p_app_user_id: "789",
    p_event_id: rejectedId,
  });
  assert.equal(Object.hasOwn(call.args, "email"), false);
});

test("missing token secret prevents approval RPC and notification creation", async () => {
  let calls = 0;
  const previous = process.env.APPROVAL_SETUP_TOKEN_SECRET;
  delete process.env.APPROVAL_SETUP_TOKEN_SECRET;
  try {
    const result = await createApprovalNotificationJob(
      { rpc: async () => { calls += 1; return { data: null, error: null }; } },
      "789"
    );
    assert.deepEqual(result, {
      status: "unavailable",
      code: "setup_secret_missing",
    });
    assert.equal(calls, 0);
  } finally {
    if (previous !== undefined) {
      process.env.APPROVAL_SETUP_TOKEN_SECRET = previous;
    }
  }
});

test("setup-token parser rejects ambiguous and malformed token values", () => {
  const valid = deriveApprovalSetupToken(eventId, 2, secret);
  assert.deepEqual(parseApprovalSetupToken(valid), {
    eventId,
    generation: 2,
  });
  assert.equal(parseApprovalSetupToken(`${valid}.extra`), null);
  assert.equal(parseApprovalSetupToken(`${eventId}.02.${valid.split(".")[2]}`), null);
  assert.equal(parseApprovalSetupToken(`access_token=${valid}`), null);
  assert.equal(parseApprovalSetupToken("header.payload.signature"), null);
  assert.equal(parseApprovalSetupToken(`${eventId}.2.short`), null);
});

test("setup-token inspection accepts only active, eligible, unexpired tokens", async () => {
  const rawToken = deriveApprovalSetupToken(eventId, 0, secret);
  const validRecord = {
    token_hash_hex: hashApprovalSetupToken(rawToken),
    generation: 0,
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    used_at: null,
    revoked_at: null,
    status: "Active",
    approval_status: "Approved",
    is_blocked: false,
    email_verified_at: null,
    auth_user_id: "auth-user",
  };
  const admin = {
    rpc: async () => ({ data: validRecord, error: null }),
  };
  assert.deepEqual(await inspectApprovalSetupToken(admin, rawToken, {
    tokenSecret: secret,
  }), {
    status: "ok",
    eventId,
    generation: 0,
    tokenHashHex: validRecord.token_hash_hex,
    authUserId: "auth-user",
  });

  for (const changes of [
    { expires_at: new Date(Date.now() - 1).toISOString() },
    { used_at: new Date().toISOString() },
    { revoked_at: new Date().toISOString() },
    { approval_status: "Pending" },
    { status: "Inactive" },
    { is_blocked: true },
    { token_hash_hex: "0".repeat(64) },
  ]) {
    const invalidAdmin = {
      rpc: async () => ({
        data: { ...validRecord, ...changes },
        error: null,
      }),
    };
    assert.deepEqual(
      await inspectApprovalSetupToken(invalidAdmin, rawToken, {
        tokenSecret: secret,
      }),
      { status: "invalid" }
    );
  }

  assert.deepEqual(
    await inspectApprovalSetupToken(
      { rpc: async () => ({ data: null, error: null }) },
      rawToken,
      { tokenSecret: secret }
    ),
    { status: "invalid" }
  );

  assert.deepEqual(
    await inspectApprovalSetupToken(
      {
        rpc: async () => ({
          data: {
            ...validRecord,
            redemption_reservation_id: "reservation-in-progress",
            redemption_started_at: new Date().toISOString(),
          },
          error: null,
        }),
      },
      rawToken,
      { tokenSecret: secret }
    ),
    { status: "in_progress" }
  );
});

test("concurrent setup redemption has one application-level winner", async () => {
  const inspected = {
    status: "ok",
    eventId,
    generation: 0,
    tokenHashHex: "a".repeat(64),
    authUserId: "auth-user",
  };
  let redeemed = false;
  const admin = {
    async rpc(name, args) {
      assert.equal(name, "redeem_approval_setup_token");
      if (redeemed) return { data: null, error: null };
      redeemed = true;
      return {
        data: {
          auth_user_id: inspected.authUserId,
          reservation_id: args.p_reservation_id,
        },
        error: null,
      };
    },
  };

  const results = await Promise.all([
    redeemApprovalSetupToken(admin, inspected, "reservation-one"),
    redeemApprovalSetupToken(admin, inspected, "reservation-two"),
  ]);
  assert.equal(results.filter((result) => result.status === "ok").length, 1);
  assert.equal(results.filter((result) => result.status === "invalid").length, 1);
});

test("redemption RPC uncertainty is cancelled before any Auth update starts", async () => {
  const inspected = {
    status: "ok",
    eventId,
    generation: 0,
    tokenHashHex: "a".repeat(64),
    authUserId: "auth-user",
  };
  const calls = [];
  const admin = {
    async rpc(name, args) {
      calls.push({ name, args });
      if (name === "redeem_approval_setup_token") {
        return { data: null, error: { code: "rpc_unavailable" } };
      }
      if (name === "cancel_approval_setup_redemption") {
        return { data: true, error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    },
  };

  const result = await redeemApprovalSetupToken(
    admin,
    inspected,
    "reservation-one"
  );

  assert.deepEqual(result, {
    status: "unavailable",
    code: "rpc_unavailable",
  });
  assert.deepEqual(calls.map(({ name }) => name), [
    "redeem_approval_setup_token",
    "cancel_approval_setup_redemption",
  ]);
  assert.equal(calls[1].args.p_reservation_id, "reservation-one");
});

test("delivery retries reuse the same token and do not repeat approval", async () => {
  const rawToken = deriveApprovalSetupToken(eventId, 0, secret);
  const persistedHash = hashApprovalSetupToken(rawToken);
  let approvalCalls = 0;
  let attempts = 0;
  const rpcCalls = [];
  const admin = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (name === "approve_user_registration_with_notification") {
        approvalCalls += 1;
        return {
          data: { event_id: eventId, was_blocked: false },
          error: null,
        };
      }
      if (name === "claim_registration_notification") {
        attempts += 1;
        return {
          data: {
            event_id: eventId,
            event_type: "registration_approved",
            lease_id: `lease-${attempts}`,
            generation: 0,
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            needs_rotation: false,
            token_hash_hex: persistedHash,
            email: "applicant@example.invalid",
          },
          error: null,
        };
      }
      if (name === "fail_approval_notification") {
        return { data: true, error: null };
      }
      if (name === "complete_approval_notification") {
        return { data: true, error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    },
  };

  assert.equal(
    (await createApprovalNotificationJob(admin, "789", {
      tokenSecret: secret,
      createEventId: () => eventId,
    })).status,
    "ok"
  );

  const sentLinks = [];
  const sendEmail = async ({ setupLink }) => {
    sentLinks.push(setupLink);
    if (sentLinks.length === 1) {
      const error = new Error("transport details must not escape");
      error.code = "ECONNECTION";
      throw error;
    }
  };
  const options = {
    tokenSecret: secret,
    appBaseUrl: "https://app.example.invalid",
    sendEmail,
  };
  assert.deepEqual(
    await dispatchApprovalNotification(admin, eventId, options),
    { status: "retryable", code: "ECONNECTION" }
  );
  assert.deepEqual(
    await dispatchApprovalNotification(admin, eventId, options),
    { status: "sent" }
  );

  assert.equal(approvalCalls, 1);
  assert.equal(attempts, 2);
  assert.equal(sentLinks.length, 2);
  assert.equal(sentLinks[0], sentLinks[1]);
  assert.equal(sentLinks[0].includes(rawToken), true);
  assert.equal(
    rpcCalls.some(({ args }) =>
      Object.values(args ?? {}).some((value) => value === rawToken)
    ),
    false
  );
});

test("near-expiry delivery token is rotated before retrying", async () => {
  const oldHash = hashApprovalSetupToken(
    deriveApprovalSetupToken(eventId, 0, secret)
  );
  let rotationArgs;
  let sentLink;
  const admin = {
    async rpc(name, args) {
      if (name === "claim_registration_notification") {
        return {
          data: {
            event_id: eventId,
            event_type: "registration_approved",
            lease_id: "lease-1",
            generation: 0,
            expires_at: new Date(Date.now() + 60_000).toISOString(),
            needs_rotation: true,
            token_hash_hex: oldHash,
            email: "applicant@example.invalid",
          },
          error: null,
        };
      }
      if (name === "rotate_expired_approval_setup_token") {
        rotationArgs = args;
        return {
          data: new Date(Date.now() + 60_000).toISOString(),
          error: null,
        };
      }
      if (name === "complete_approval_notification") {
        return { data: true, error: null };
      }
      throw new Error(`Unexpected RPC: ${name}`);
    },
  };

  const result = await dispatchApprovalNotification(admin, eventId, {
    tokenSecret: secret,
    appBaseUrl: "https://app.example.invalid",
    sendEmail: async ({ setupLink }) => { sentLink = setupLink; },
  });
  const rotatedToken = deriveApprovalSetupToken(eventId, 1, secret);
  assert.deepEqual(result, { status: "sent" });
  assert.equal(rotationArgs.p_expected_generation, 0);
  assert.equal(rotationArgs.p_token_hash_hex, hashApprovalSetupToken(rotatedToken));
  assert.equal(sentLink.includes(rotatedToken), true);
});

test("SMTP adapter reports missing configuration and sanitized transport errors", async () => {
  const send = createApprovalMailer({ env: {} });
  await assert.rejects(
    send({
      to: "applicant@example.invalid",
      setupLink: "https://app.example.invalid/set-password#setup_token=secret",
      expiresAt: new Date().toISOString(),
      eventId,
      appBaseUrl: "https://app.example.invalid",
    }),
    (error) => error.code === "smtp_not_configured"
  );
  assert.equal(
    getSafeApprovalMailErrorCode(new Error("provider response with credentials")),
    "delivery_failed"
  );
});

test("SMTP adapter sends an approval-only password setup notice over TLS", async () => {
  let transportOptions;
  let message;
  const send = createApprovalMailer({
    env: {
      SMTP_HOST: "smtp.example.invalid",
      SMTP_PORT: "587",
      SMTP_USER: "smtp-user",
      SMTP_PASSWORD: "test-secret",
      SMTP_FROM: "Hope, Inc. <no-reply@example.invalid>",
    },
    createTransport(options) {
      transportOptions = options;
      return {
        async sendMail(value) {
          message = value;
          return { accepted: ["applicant@example.invalid"] };
        },
      };
    },
  });
  const setupLink =
    "https://app.example.invalid/set-password#setup_token=opaque-token";
  const result = await send({
    to: "applicant@example.invalid",
    setupLink,
    expiresAt: "2030-01-01T00:00:00.000Z",
    eventId,
    appBaseUrl: "https://app.example.invalid",
  });

  assert.deepEqual(result, { accepted: true });
  assert.equal(transportOptions.secure, false);
  assert.equal(transportOptions.requireTLS, true);
  assert.equal(message.to, "applicant@example.invalid");
  assert.equal(message.text.includes("account has been approved"), true);
  assert.equal(message.text.includes(setupLink), true);
  assert.equal(message.text.includes("one-time"), true);
  assert.equal(message.text.includes("expires"), true);
  assert.equal(message.text.includes("Google sign-in remains available"), true);
  assert.equal(message.text.includes("Temporary password"), false);
});

test("SMTP adapter sends a professional rejection notice to the registered address", async () => {
  let message;
  const send = createRejectionMailer({
    env: {
      SMTP_HOST: "smtp.example.invalid",
      SMTP_PORT: "465",
      SMTP_USER: "smtp-user",
      SMTP_PASSWORD: "test-secret",
      SMTP_FROM: "Hope, Inc. <no-reply@example.invalid>",
    },
    createTransport(options) {
      assert.equal(options.secure, true);
      return {
        async sendMail(value) {
          message = value;
          return { accepted: ["Applicant@example.invalid"] };
        },
      };
    },
  });
  const result = await send({
    to: "applicant@example.invalid",
    eventId,
    appBaseUrl: "https://app.example.invalid",
  });
  assert.deepEqual(result, { accepted: true });
  assert.equal(message.to, "applicant@example.invalid");
  assert.match(message.subject, /Hope, Inc/);
  assert.match(message.text, /registration was not approved/i);
  assert.match(message.text, /contact a Hope, Inc\. administrator/i);
  assert.doesNotMatch(message.text, /reason|internal|superadmin/i);
});

test("worker processes mixed consecutive events independently and retries a failed recipient", async () => {
  const events = [
    makeNotificationEvent(1, "registration_approved"),
    makeNotificationEvent(2, "registration_rejected"),
    makeNotificationEvent(3, "registration_approved"),
    makeNotificationEvent(4, "registration_rejected"),
  ];
  const harness = createOutboxHarness(events);
  const attempted = [];
  const sendOptions = {
    tokenSecret: secret,
    appBaseUrl: "https://app.example.invalid",
    sendEmail: async ({ to }) => {
      attempted.push(["approval", to]);
    },
    sendRejection: async ({ to }) => {
      attempted.push(["rejection", to]);
      if (to === "applicant-2@example.invalid") {
        throw Object.assign(new Error("provider details"), { code: "ECONNECTION" });
      }
    },
  };

  const firstRun = await processDueRegistrationNotifications(
    harness.admin,
    sendOptions
  );
  assert.deepEqual(firstRun, {
    status: "ok",
    scanned: 4,
    attempted: 4,
    sent: 3,
    pending: 0,
    retryable: 1,
  });
  assert.deepEqual(attempted.map(([, address]) => address), events.map(({ email }) => email));
  assert.equal(harness.rows.size, harness.eventCountAtCreation);
  assert.equal(harness.rows.get(events[1].event_id).status, "retryable");
  assert.equal(harness.rows.get(events[1].event_id).last_error_code, "ECONNECTION");

  harness.rows.get(events[1].event_id).can_retry = true;
  const secondRun = await processDueRegistrationNotifications(
    harness.admin,
    {
      ...sendOptions,
      sendRejection: async ({ to }) => { attempted.push(["rejection-retry", to]); },
    }
  );
  assert.equal(secondRun.attempted, 1);
  assert.equal(secondRun.sent, 1);
  assert.equal(harness.rows.size, harness.eventCountAtCreation);
  assert.equal(harness.rows.get(events[1].event_id).status, "sent");
});

test("concurrent notification workers claim an event only once", async () => {
  const event = makeNotificationEvent(7, "registration_rejected");
  const harness = createOutboxHarness([event]);
  let sends = 0;
  const options = {
    appBaseUrl: "https://app.example.invalid",
    sendRejection: async () => {
      sends += 1;
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
  const results = await Promise.all([
    dispatchRegistrationNotification(harness.admin, event.event_id, options),
    dispatchRegistrationNotification(harness.admin, event.event_id, options),
  ]);
  assert.equal(sends, 1);
  assert.equal(results.filter((result) => result.status === "sent").length, 1);
  assert.equal(harness.rows.get(event.event_id).status, "sent");
  assert.equal(harness.rows.size, 1);
});

test("setup links use a safe HTTPS origin and a URL fragment", () => {
  const token = deriveApprovalSetupToken(eventId, 0, secret);
  const link = createApprovalSetupLink("https://app.example.invalid", token);
  assert.equal(link.startsWith("https://app.example.invalid/set-password#"), true);
  assert.equal(link.includes(token), true);
  assert.equal(createApprovalSetupLink("https://app.example.invalid/path", token), null);
  assert.equal(createApprovalSetupLink("http://example.invalid", token), null);
});
