import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createApprovalNotificationJob,
  createApprovalSetupLink,
  deriveApprovalSetupToken,
  dispatchApprovalNotification,
  hashApprovalSetupToken,
  inspectApprovalSetupToken,
  isEqualDigestHex,
  parseApprovalSetupToken,
  redeemApprovalSetupToken,
} from "./approval-notifications.mjs";
import {
  createApprovalMailer,
  getSafeApprovalMailErrorCode,
} from "./approval-mail.mjs";

const eventId = "371ce88b-35f6-4bbc-a174-e6c29cfedd44";
const secret = "test-approval-secret-for-unit-tests";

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
    email_verified_at: new Date().toISOString(),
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
    { email_verified_at: null },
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
      if (name === "claim_approval_notification") {
        attempts += 1;
        return {
          data: {
            event_id: eventId,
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
      if (name === "claim_approval_notification") {
        return {
          data: {
            event_id: eventId,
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

test("setup links use a safe HTTPS origin and a URL fragment", () => {
  const token = deriveApprovalSetupToken(eventId, 0, secret);
  const link = createApprovalSetupLink("https://app.example.invalid", token);
  assert.equal(link.startsWith("https://app.example.invalid/set-password#"), true);
  assert.equal(link.includes(token), true);
  assert.equal(createApprovalSetupLink("https://app.example.invalid/path", token), null);
  assert.equal(createApprovalSetupLink("http://example.invalid", token), null);
});
