const { randomUUID } = require("node:crypto");
const { Client } = require("pg");

const APPLICATION_NAME = "role-change-concurrency";
const ACCOUNT_EMAILS = [
  "role.concurrent.first@example.invalid",
  "role.concurrent.second@example.invalid",
];

function assertDisposableDatabase() {
  if (
    process.env.DB_ENV !== "development" ||
    !["localhost", "127.0.0.1"].includes(process.env.DB_HOST) ||
    typeof process.env.DB_NAME !== "string" ||
    !/(?:_dev|_development)$/.test(process.env.DB_NAME)
  ) {
    throw new Error(
      "Role-change concurrency verification is restricted to a disposable local development database."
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

async function waitForAdvisoryLockWaiters(admin) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const waiting = await admin.query(
      `SELECT COUNT(*)::integer AS count
       FROM pg_stat_activity
       WHERE datname = current_database()
         AND application_name IN ($1, $2)
         AND wait_event_type = 'Lock'`,
      [`${APPLICATION_NAME}-1`, `${APPLICATION_NAME}-2`]
    );
    if (waiting.rows[0].count === 2) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Both role changes did not contend on the last-Superadmin guard.");
}

async function loadOrCreateAccounts(admin) {
  const existing = await admin.query(
    `SELECT account.id, account.auth_user_id, role.name AS role
     FROM public.app_user AS account
     JOIN public.role AS role ON role.id = account.role_id
     WHERE account.email = ANY($1::text[])
     ORDER BY account.email`,
    [ACCOUNT_EMAILS]
  );
  if (existing.rows.length === 2) return existing.rows;
  if (existing.rows.length !== 0) {
    throw new Error("Incomplete prior concurrency fixtures require disposable database cleanup.");
  }

  const eligible = await admin.query(
    `SELECT COUNT(*)::integer AS count
     FROM public.app_user AS account
     WHERE public.app_user_is_active_superadmin(account)`
  );
  if (eligible.rows[0].count !== 0) {
    throw new Error("The disposable database must not contain unrelated eligible Superadmins.");
  }

  const role = await admin.query(
    "SELECT id FROM public.role WHERE name = 'Superadmin' AND status = 'Active'"
  );
  if (!role.rows[0]) throw new Error("The active Superadmin role is required.");
  const accounts = [];
  for (const [index, email] of ACCOUNT_EMAILS.entries()) {
    const authUserId = randomUUID();
    await admin.query(
      `INSERT INTO auth.users (id, email, email_confirmed_at)
       VALUES ($1, $2, CURRENT_TIMESTAMP)`,
      [authUserId, email]
    );
    const profile = await admin.query(
      `INSERT INTO public.app_user (
         first_name, last_name, email, auth_user_id, role_id, status,
         approval_status, is_blocked, email_verified_at
       )
       VALUES ('Role Change', $1, $2, $3, $4, 'Active', 'Approved', FALSE, CURRENT_TIMESTAMP)
       RETURNING id, auth_user_id`,
      [String(index + 1), email, authUserId, role.rows[0].id]
    );
    accounts.push({
      id: profile.rows[0].id,
      auth_user_id: profile.rows[0].auth_user_id,
      role: "Superadmin",
    });
  }
  return accounts;
}

async function ensureTwoEligibleSuperadmins(admin, accounts) {
  const eligible = await admin.query(
    `SELECT COUNT(*)::integer AS count
     FROM public.app_user AS account
     WHERE public.app_user_is_active_superadmin(account)
       AND account.id::text <> ALL($1::text[])`,
    [accounts.map((account) => String(account.id))]
  );
  if (eligible.rows[0].count !== 0) {
    throw new Error("The disposable database contains unrelated eligible Superadmins.");
  }

  const current = await admin.query(
    `SELECT account.id, role.name AS role, role.status AS role_status,
            account.status, account.approval_status, account.is_blocked
     FROM public.app_user AS account
     JOIN public.role AS role ON role.id = account.role_id
     WHERE account.id::text = ANY($1::text[])
     ORDER BY account.id`,
    [accounts.map((account) => String(account.id))]
  );
  if (current.rows.length !== 2 || current.rows.some((account) =>
    account.role_status !== "Active" ||
    account.status !== "Active" ||
    account.approval_status !== "Approved" ||
    account.is_blocked
  )) {
    throw new Error("The concurrency fixtures must remain active, approved, and unblocked.");
  }
  const currentSuperadmins = current.rows.filter((account) => account.role === "Superadmin");
  if (currentSuperadmins.length === 2) return;
  if (currentSuperadmins.length !== 1) {
    throw new Error("The concurrency fixtures must have exactly one eligible Superadmin before the test.");
  }
  const user = current.rows.find((account) => account.role === "User");
  if (!user) throw new Error("The second concurrency fixture must have the User role.");
  const promoted = await admin.query(
    `SELECT public.change_managed_user_role($1, $2, 'User', 'Superadmin') AS result`,
    [String(currentSuperadmins[0].id), String(user.id)]
  );
  if (!promoted.rows[0].result) {
    throw new Error("Could not restore the second Superadmin concurrency fixture.");
  }
}

async function main() {
  assertDisposableDatabase();
  const admin = createClient(`${APPLICATION_NAME}-setup`);
  const contenders = [
    createClient(`${APPLICATION_NAME}-1`),
    createClient(`${APPLICATION_NAME}-2`),
  ];
  let adminConnected = false;
  let lockHeld = false;
  const connectedContenders = [];

  try {
    await admin.connect();
    adminConnected = true;
    await admin.query("BEGIN");
    lockHeld = true;
    const accounts = await loadOrCreateAccounts(admin);
    await ensureTwoEligibleSuperadmins(admin, accounts);
    await admin.query("COMMIT");
    lockHeld = false;
    for (const contender of contenders) {
      await contender.connect();
      connectedContenders.push(contender);
    }

    await admin.query("BEGIN");
    lockHeld = true;
    await admin.query(
      "SELECT pg_advisory_xact_lock(hashtextextended('public.protect_last_active_superadmin', 0))"
    );
    const attempts = accounts.map((account, index) =>
      contenders[index].query(
        `SELECT public.change_managed_user_role($1, $1, 'Superadmin', 'User') AS result`,
        [String(account.id)]
      )
    );
    await waitForAdvisoryLockWaiters(admin);
    await admin.query("COMMIT");
    lockHeld = false;

    const results = await Promise.allSettled(attempts);
    const winners = results.filter(
      (result) => result.status === "fulfilled" && result.value.rows[0].result === true
    );
    const rejected = results.filter(
      (result) => result.status === "rejected" && result.reason?.code === "23001"
    );
    if (winners.length !== 1 || rejected.length !== 1) {
      throw new Error(
        `Expected one role-change winner and one last-Superadmin rejection; received ${winners.length} and ${rejected.length}.`
      );
    }
    const winnerIndex = results.findIndex(
      (result) => result.status === "fulfilled" && result.value.rows[0].result === true
    );
    const loserIndex = winnerIndex === 0 ? 1 : 0;

    const finalState = await admin.query(
      `SELECT COUNT(*)::integer AS count
       FROM public.app_user AS account
       WHERE account.id::text = ANY($1::text[])
         AND public.app_user_is_active_superadmin(account)`,
      [accounts.map((account) => String(account.id))]
    );
    if (finalState.rows[0].count !== 1) {
      throw new Error("Concurrent role changes did not preserve exactly one eligible Superadmin.");
    }

    await contenders[0].query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    let isolationRejected = false;
    try {
      await contenders[0].query(
        `SELECT public.change_managed_user_role($1, $2, 'User', 'Admin')`,
        [String(accounts[winnerIndex].id), String(accounts[loserIndex].id)]
      );
    } catch (error) {
      isolationRejected = error?.code === "22023";
    } finally {
      await contenders[0].query("ROLLBACK");
    }
    if (!isolationRejected) {
      throw new Error("Role changes must fail closed outside READ COMMITTED isolation.");
    }
    console.log("Role-change concurrency verification passed (one winner, one protected).");
    console.log("The disposable database retains the two role fixtures for safe repeat runs.");
  } finally {
    if (lockHeld && adminConnected) await admin.query("ROLLBACK");
    await Promise.all(connectedContenders.map((contender) => contender.end()));
    if (adminConnected) await admin.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Role-change verification failed.");
  process.exitCode = 1;
});
