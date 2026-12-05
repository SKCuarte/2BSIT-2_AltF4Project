const { randomUUID } = require("node:crypto");
const { Client } = require("pg");

function assertDisposableDatabase() {
  const host = process.env.DB_HOST;
  const database = process.env.DB_NAME;
  if (
    process.env.DB_ENV !== "development" ||
    !["localhost", "127.0.0.1"].includes(host) ||
    typeof database !== "string" ||
    !/(?:_dev|_development)$/.test(database)
  ) {
    throw new Error(
      "Registration notification concurrency verification is restricted to a disposable local development database."
    );
  }
}

function createClient(applicationName) {
  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    ssl: process.env.DB_SSL === "true",
    application_name: applicationName,
  });
}

async function main() {
  assertDisposableDatabase();
  const authUserId = randomUUID();
  const eventId = randomUUID();
  const email = `registration.concurrent.${authUserId}@example.invalid`;
  const admin = createClient("registration-notification-concurrency-setup");
  const contenders = [
    createClient("registration-notification-worker-1"),
    createClient("registration-notification-worker-2"),
  ];
  let appUserId;
  let adminConnected = false;
  const connectedContenders = [];

  try {
    await admin.connect();
    adminConnected = true;
    await admin.query(
      `INSERT INTO auth.users (id, email, email_confirmed_at)
       VALUES ($1, $2, NULL)`,
      [authUserId, email]
    );
    const role = await admin.query(
      "SELECT id FROM public.role WHERE name = 'User' AND status = 'Active' LIMIT 1"
    );
    if (!role.rows[0]) throw new Error("The active User role is required.");

    const profile = await admin.query(
      `INSERT INTO public.app_user (
         first_name, last_name, email, auth_user_id, role_id, status,
         approval_status, is_blocked, email_verified_at
       )
       VALUES ('Concurrent', 'Notification', $1, $2, $3, 'Active', 'Pending', FALSE, NULL)
       RETURNING id`,
      [email, authUserId, role.rows[0].id]
    );
    appUserId = profile.rows[0].id;

    const rejection = await admin.query(
      "SELECT public.reject_user_registration_with_notification($1, $2) AS result",
      [String(appUserId), eventId]
    );
    if (!rejection.rows[0].result) {
      throw new Error("The pending registration was not rejected.");
    }

    for (const contender of contenders) {
      await contender.connect();
      connectedContenders.push(contender);
    }

    const claims = await Promise.all(contenders.map((contender) =>
      contender.query(
        "SELECT public.claim_registration_notification($1) AS result",
        [eventId]
      )
    ));
    const winners = claims.filter((claim) => claim.rows[0].result !== null);
    if (
      winners.length !== 1 ||
      winners[0].rows[0].result.event_type !== "registration_rejected" ||
      winners[0].rows[0].result.email !== email
    ) {
      throw new Error("Concurrent workers must claim one event and its registered recipient exactly once.");
    }

    const event = await admin.query(
      `SELECT status, attempts, recipient_email
       FROM public.approval_notification_outbox
       WHERE event_id = $1`,
      [eventId]
    );
    if (
      event.rows[0]?.status !== "sending" ||
      event.rows[0]?.attempts !== 1 ||
      event.rows[0]?.recipient_email !== email
    ) {
      throw new Error("The outbox lease did not protect the event from duplicate claims.");
    }
    console.log("Registration notification concurrency verification passed (one claim).");
  } finally {
    for (const contender of connectedContenders) await contender.end();
    if (adminConnected) {
      if (appUserId !== undefined) {
        await admin.query(
          "DELETE FROM public.approval_notification_outbox WHERE event_id = $1",
          [eventId]
        );
        await admin.query("DELETE FROM public.app_user WHERE id = $1", [appUserId]);
      }
      await admin.query("DELETE FROM auth.users WHERE id = $1", [authUserId]);
      await admin.end();
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Verification failed.");
  process.exitCode = 1;
});
