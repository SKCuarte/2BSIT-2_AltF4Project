const { createHash, randomBytes, randomUUID } = require("node:crypto");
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
      "Approval concurrency verification is restricted to a disposable local development database."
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
  const eventId = randomUUID();
  const authUserId = randomUUID();
  const email = `approval.concurrent.${authUserId}@example.invalid`;
  const tokenHash = createHash("sha256")
    .update(randomBytes(32))
    .digest("hex");
  const admin = createClient("approval-concurrency-setup");
  const contenders = [
    createClient("approval-concurrency-redemption-1"),
    createClient("approval-concurrency-redemption-2"),
  ];
  let appUserId;
  let lockHeld = false;
  let adminConnected = false;
  const connectedContenders = [];

  try {
    await admin.connect();
    adminConnected = true;
    await admin.query(
      `INSERT INTO auth.users (id, email, email_confirmed_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)`,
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
       VALUES ('Concurrent', 'Setup', $1, $2, $3, 'Active', 'Pending', FALSE, CURRENT_TIMESTAMP)
       RETURNING id`,
      [email, authUserId, role.rows[0].id]
    );
    appUserId = profile.rows[0].id;

    const approval = await admin.query(
      `SELECT public.approve_user_registration_with_notification($1, $2, $3) AS result`,
      [String(appUserId), eventId, tokenHash]
    );
    if (!approval.rows[0].result) {
      throw new Error("Verified pending registration was not approved.");
    }

    for (const contender of contenders) {
      await contender.connect();
      connectedContenders.push(contender);
    }
    await admin.query("BEGIN");
    lockHeld = true;
    await admin.query(
      `SELECT event_id
       FROM public.approval_setup_token
       WHERE event_id = $1
       FOR UPDATE`,
      [eventId]
    );

    const reservationIds = [randomUUID(), randomUUID()];
    const attempts = contenders.map((contender, index) =>
      contender.query(
        `SELECT public.redeem_approval_setup_token($1, 0, $2, $3) AS result`,
        [eventId, tokenHash, reservationIds[index]]
      )
    );

    const deadline = Date.now() + 5000;
    let waitingConnections = 0;
    while (Date.now() < deadline) {
      const waiting = await admin.query(
        `SELECT COUNT(*)::integer AS count
         FROM pg_stat_activity
         WHERE datname = current_database()
           AND application_name IN (
             'approval-concurrency-redemption-1',
             'approval-concurrency-redemption-2'
           )
           AND wait_event_type = 'Lock'`
      );
      waitingConnections = waiting.rows[0].count;
      if (waitingConnections === 2) break;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    await admin.query("COMMIT");
    lockHeld = false;
    const results = await Promise.all(attempts);
    const winners = results.filter((result) => result.rows[0].result !== null);
    if (waitingConnections !== 2 || winners.length !== 1) {
      throw new Error(
        `Expected one winner from two concurrent redemptions; observed ${winners.length}.`
      );
    }

    const winnerReservationId = winners[0].rows[0].result.reservation_id;
    const token = await admin.query(
      "SELECT used_at, redemption_reservation_id FROM public.approval_setup_token WHERE event_id = $1",
      [eventId]
    );
    const reservations = await admin.query(
      "SELECT COUNT(*)::integer AS count FROM public.password_setup_reservation WHERE auth_user_id = $1",
      [authUserId]
    );
    if (
      token.rows[0]?.used_at ||
      token.rows[0]?.redemption_reservation_id !== winnerReservationId ||
      reservations.rows[0].count !== 1
    ) {
      throw new Error("The winning redemption did not claim the token and reserve password setup.");
    }
    console.log("Approval setup concurrency verification passed (one winner).");
  } finally {
    if (lockHeld && adminConnected) await admin.query("ROLLBACK");
    for (const contender of connectedContenders) await contender.end();
    if (adminConnected) {
      if (appUserId !== undefined) {
        await admin.query(
          "DELETE FROM public.password_setup_reservation WHERE auth_user_id = $1",
          [authUserId]
        );
        await admin.query(
          "DELETE FROM public.approval_setup_token WHERE event_id = $1",
          [eventId]
        );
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
