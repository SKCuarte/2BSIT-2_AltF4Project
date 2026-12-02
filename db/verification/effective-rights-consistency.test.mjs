import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import pg from "pg";
import { loadDashboardAccess } from "../../web/lib/dashboard-access.mjs";
import { hasRight } from "../../web/lib/dashboard-policy.mjs";

const { Client } = pg;
const authIds = {
  superadmin: "00000000-0000-4000-8000-000000000001",
  admin: "00000000-0000-4000-8000-000000000002",
  user: "00000000-0000-4000-8000-000000000003",
  secondarySuperadmin: "00000000-0000-4000-8000-000000000004",
};
const effectiveRightsColumns = [
  { name: "user_id", type: "bigint" },
  { name: "user_email", type: "character varying(320)" },
  { name: "is_blocked", type: "boolean" },
  { name: "module_code", type: "character varying(30)" },
  { name: "module_name", type: "character varying(80)" },
  { name: "right_code", type: "character varying(60)" },
  { name: "granted", type: "boolean" },
  { name: "approval_status", type: "character varying(12)" },
];

function databaseClient() {
  assert.equal(process.env.GITHUB_ACTIONS, "true", "This integration test is GitHub Actions-only");
  assert.equal(process.env.CI, "true", "This integration test is CI-only");
  assert.equal(process.env.DB_ENV, "development");
  assert.equal(process.env.DB_HOST, "localhost");
  assert.equal(process.env.DB_PORT, "5432");
  assert.equal(process.env.DB_NAME, "hope_test");
  assert.equal(process.env.DB_USER, "postgres");
  assert.equal(process.env.DB_PASSWORD, "postgres");
  assert.notEqual(process.env.DB_SSL, "true");

  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
  });
}

async function withDatabase(run) {
  const client = databaseClient();
  await client.connect();
  try {
    await client.query("BEGIN");
    return await run(client);
  } finally {
    await client.query("ROLLBACK");
    await client.end();
  }
}

async function createFixtures(client) {
  const roles = await client.query(
    "SELECT id, name FROM public.role WHERE name IN ('User', 'Admin', 'Superadmin')"
  );
  const roleIds = Object.fromEntries(roles.rows.map((role) => [role.name, role.id]));

  const createAccount = async (label, roleId, authUserId) => {
    const result = await client.query(
      `INSERT INTO public.app_user
        (first_name, last_name, email, role_id, auth_user_id, approval_status)
       VALUES ('CI', $1, $2, $3, $4, 'Approved')
       RETURNING id`,
      [label, `ci-${label.toLowerCase()}@example.invalid`, roleId, authUserId]
    );
    return result.rows[0].id;
  };

  const superadminId = await createAccount(
    "Superadmin",
    roleIds.Superadmin,
    authIds.superadmin
  );
  const adminId = await createAccount("Admin", roleIds.Admin, authIds.admin);
  const userId = await createAccount("User", roleIds.User, authIds.user);
  const secondarySuperadminId = await createAccount(
    "SecondarySuperadmin",
    roleIds.Superadmin,
    authIds.secondarySuperadmin
  );

  const rights = await client.query(`
    SELECT rights.id, rights.code, rights.action, module.code AS module_code
    FROM public.rights
    JOIN public.module ON module.id = rights.module_id
    WHERE rights.status = 'Active' AND module.status = 'Active'
    ORDER BY rights.id
  `);
  assert.equal(rights.rowCount, 36, "Expected the seeded 36-right catalogue");

  return {
    accounts: [
      { userId: superadminId, authUserId: authIds.superadmin },
      { userId: adminId, authUserId: authIds.admin },
      { userId, authUserId: authIds.user },
    ],
    superadminId,
    secondarySuperadminId,
    adminId,
    userId,
    rights: rights.rows,
  };
}

async function getSqlRights(client, userId) {
  const result = await client.query(
    `SELECT module_code, module_name, right_code, granted, is_blocked, approval_status
     FROM public.v_user_effective_rights
     WHERE user_id = $1`,
    [userId]
  );
  return result.rows;
}

async function getEffectiveRightsColumns(client) {
  const result = await client.query(`
    SELECT attribute.attname AS name,
           pg_catalog.format_type(attribute.atttypid, attribute.atttypmod) AS type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.v_user_effective_rights'::regclass
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped
    ORDER BY attribute.attnum
  `);
  return result.rows;
}

async function getEffectiveRightsObjectMetadata(client) {
  const result = await client.query(`
    SELECT oid::text, relowner::text AS owner, relacl::text AS acl
    FROM pg_catalog.pg_class
    WHERE oid = 'public.v_user_effective_rights'::regclass
  `);
  return result.rows[0];
}

async function getDependencyCount(client) {
  const result = await client.query(`
    SELECT COUNT(*)::INTEGER AS count
    FROM pg_catalog.pg_depend AS dependency
    JOIN pg_catalog.pg_rewrite AS rewrite
      ON dependency.classid = 'pg_catalog.pg_rewrite'::regclass
     AND dependency.objid = rewrite.oid
    WHERE rewrite.ev_class = 'public.task8_effective_rights_dependency_probe'::regclass
      AND dependency.refclassid = 'pg_catalog.pg_class'::regclass
      AND dependency.refobjid = 'public.v_user_effective_rights'::regclass
  `);
  return result.rows[0].count;
}

async function getApplicationAccess(client, userId) {
  const accountResult = await client.query(
    `SELECT account.id, account.status, account.is_blocked,
            account.approval_status, role.name AS role, role.status AS role_status
     FROM public.app_user AS account
     JOIN public.role AS role ON role.id = account.role_id
     WHERE account.id = $1`,
    [userId]
  );
  const account = accountResult.rows[0];
  if (!account || account.status !== "Active" || account.is_blocked ||
      account.approval_status !== "Approved" || account.role_status !== "Active" ||
      !["User", "Admin", "Superadmin"].includes(account.role)) {
    return { status: "forbidden" };
  }

  const [rightsResult, permissionsResult] = await Promise.all([
    client.query(`
      SELECT rights.id, module.code AS module, rights.action
      FROM public.rights
      JOIN public.module ON module.id = rights.module_id
      WHERE rights.status = 'Active' AND module.status = 'Active'
    `),
    account.role !== "Superadmin"
      ? client.query(
          "SELECT right_id FROM public.user_permission WHERE user_id = $1 AND status = 'Active'",
          [userId]
        )
      : Promise.resolve({ rows: [] }),
  ]);
  const catalogue = rightsResult.rows.map((right) => ({
    id: String(right.id),
    module: right.module,
    action: right.action,
  }));
  assert.ok(catalogue.every((right) => right.module));

  const assignedRightIds = new Set(
    permissionsResult.rows.map((permission) => String(permission.right_id))
  );
  const grants = account.role !== "Superadmin"
    ? catalogue.filter((right) => assignedRightIds.has(right.id))
    : [];
  return { status: "ok", role: account.role, catalogue, grants };
}

async function assertSqlAndApplicationMatch(client, userId) {
  const [sqlRights, activeRights, access] = await Promise.all([
    getSqlRights(client, userId),
    client.query(`
      SELECT module.code AS module_code, rights.action, rights.code AS right_code
      FROM public.rights
      JOIN public.module ON module.id = rights.module_id
      WHERE rights.status = 'Active' AND module.status = 'Active'
      ORDER BY rights.code
    `),
    getApplicationAccess(client, userId),
  ]);
  assert.equal(access.status, "ok");

  const sqlByCode = new Map(sqlRights.map((right) => [right.right_code, right]));
  const expectedCodes = activeRights.rows.map((right) => right.right_code);
  assert.equal(sqlRights.length, expectedCodes.length, "View must return one row per active right");
  assert.equal(sqlByCode.size, sqlRights.length, "View must not duplicate right rows");
  assert.deepEqual(
    [...sqlByCode.keys()].sort(),
    [...expectedCodes].sort(),
    "View rows must be present for every active right and absent for inactive rights/modules"
  );

  for (const right of activeRights.rows) {
    const sqlRow = sqlByCode.get(right.right_code);
    assert.ok(sqlRow, `Missing view row for ${right.right_code}`);
    assert.equal(
      sqlRow.granted,
      hasRight(access, right.module_code, right.action),
      `${right.module_code}/${right.action} differs between SQL and hasRight()`
    );
  }

  const activeModules = await client.query(
    "SELECT code FROM public.module WHERE status = 'Active' ORDER BY code"
  );
  for (const { code } of activeModules.rows) {
    const sqlAllowed = sqlRights.some(
      (right) => right.module_code === code && right.granted
    );
    assert.equal(
      hasRight(access, code),
      sqlAllowed,
      `${code} module-level result differs between SQL and hasRight()`
    );
  }

  const unknownRows = await client.query(
    `SELECT right_code FROM public.v_user_effective_rights
     WHERE module_code = 'UNKNOWN_MODULE' OR right_code = 'UNKNOWN_RIGHT'`
  );
  assert.equal(unknownRows.rowCount, 0, "View must not expose unknown modules or rights");
  const unknownActionRows = await client.query(`
    SELECT effective.right_code
    FROM public.v_user_effective_rights AS effective
    JOIN public.rights ON rights.code = effective.right_code
    WHERE effective.module_code = 'CUSTOMER' AND rights.action = 'UNKNOWN_RIGHT'
  `);
  assert.equal(unknownActionRows.rowCount, 0, "View must not expose an unknown action");
  assert.equal(hasRight(access, "UNKNOWN_MODULE"), false);
  assert.equal(hasRight(access, "CUSTOMER", "UNKNOWN_RIGHT"), false);
}

async function createDashboardAccessClient(client) {
  const [accounts, roles, modules, rights, permissions] = await Promise.all([
    client.query("SELECT id, auth_user_id, role_id, is_blocked, approval_status, status FROM public.app_user"),
    client.query("SELECT id, name, status FROM public.role"),
    client.query("SELECT id, code, status FROM public.module"),
    client.query("SELECT id, module_id, action, status FROM public.rights"),
    client.query("SELECT user_id, right_id, status FROM public.user_permission"),
  ]);
  const rows = {
    app_user: accounts.rows,
    role: roles.rows,
    module: modules.rows,
    rights: rights.rows,
    user_permission: permissions.rows,
  };

  return {
    from(table) {
      assert.ok(Object.hasOwn(rows, table), `Unexpected access table: ${table}`);
      const filters = [];
      const query = {
        select() {
          return query;
        },
        eq(column, value) {
          filters.push([column, value]);
          return query;
        },
        maybeSingle() {
          const data = rows[table].find((row) =>
            filters.every(([column, value]) => String(row[column]) === String(value))
          ) ?? null;
          return Promise.resolve({ data, error: null });
        },
        then(resolve, reject) {
          const data = rows[table].filter((row) =>
            filters.every(([column, value]) => String(row[column]) === String(value))
          );
          return Promise.resolve({ data, error: null, count: data.length }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

async function expectTriggerDenial(client, label, query, values, mismatches) {
  await client.query("SAVEPOINT rights_policy_probe");
  let error;
  try {
    await client.query(query, values);
  } catch (caught) {
    error = caught;
  }
  await client.query("ROLLBACK TO SAVEPOINT rights_policy_probe");
  await client.query("RELEASE SAVEPOINT rights_policy_probe");
  if (!error) {
    mismatches.push(label);
  } else {
    assert.equal(error.code, "42501", `${label} failed for an unexpected reason`);
  }
}

async function expectServiceRolePrivilegeDenial(client, label, query, values) {
  await client.query("SAVEPOINT service_role_write_probe");
  await client.query("SET LOCAL ROLE service_role");
  let error;
  try {
    if (values === undefined) await client.query(query);
    else await client.query(query, values);
  } catch (caught) {
    error = caught;
  }
  await client.query("ROLLBACK TO SAVEPOINT service_role_write_probe");
  await client.query("RELEASE SAVEPOINT service_role_write_probe");
  assert.equal(error?.code, "42501", `${label} must be denied by table privileges`);
}

async function expectRpcDenial(client, label, actorId, targetId, rightIds, mismatches) {
  await client.query("SAVEPOINT rights_rpc_policy_probe");
  await client.query("SET LOCAL ROLE service_role");
  let error;
  try {
    await client.query(
      "SELECT public.manage_user_permissions($1, $2, $3::BIGINT[])",
      [String(actorId), String(targetId), rightIds]
    );
  } catch (caught) {
    error = caught;
  }
  await client.query("ROLLBACK TO SAVEPOINT rights_rpc_policy_probe");
  await client.query("RELEASE SAVEPOINT rights_rpc_policy_probe");
  if (!error) {
    mismatches.push(label);
  } else {
    assert.equal(error.code, "42501", `${label} failed for an unexpected reason`);
  }
}

async function callPermissionRpc(client, actorId, targetId, rightIds) {
  await client.query("SET LOCAL ROLE service_role");
  try {
    return await client.query(
      "SELECT public.manage_user_permissions($1, $2, $3::BIGINT[]) AS changed_count",
      [String(actorId), String(targetId), rightIds]
    );
  } finally {
    await client.query("RESET ROLE");
  }
}

test("The migration chain through 016 preserves effective-rights view metadata", async () => {
  await withDatabase(async (client) => {
    const migrations = await client.query(
      "SELECT filename FROM public.schema_migrations ORDER BY filename"
    );
    const applied = migrations.rows.map((row) => row.filename);
    const migration010 = "010_admin_implicit_effective_rights.sql";
    const migration013 = "013_grant_service_role_catalogue_read.sql";
    const migration014 = "014_enforce_superadmin_user_rights_policy.sql";
    const migration015 = "015_superadmin_only_implicit_rights.sql";
    const migration016 = "016_lock_down_permission_rpc_writes.sql";
    const migrationIndex = applied.indexOf(migration010);
    assert.notEqual(migrationIndex, -1, "Migration 010 must be applied");
    const migration014Index = applied.indexOf(migration014);
    assert.notEqual(migration014Index, -1, "Migration 014 must be applied");
    const migration015Index = applied.indexOf(migration015);
    assert.notEqual(migration015Index, -1, "Migration 015 must be applied");
    const migration016Index = applied.indexOf(migration016);
    assert.notEqual(migration016Index, -1, "Migration 016 must be applied");
    assert.deepEqual(applied.slice(0, migration016Index + 1), [
      "001_hope_base_structure.sql",
      "002_hope_sample_data.sql",
      "003_user_management.sql",
      "004_supabase_auth_profiles.sql",
      "005_gate_rights_by_approval.sql",
      "006_lock_down_user_management_api_access.sql",
      "007_password_reset_token.sql",
      "008_protect_last_superadmin.sql",
      "009_protect_dashboard_module_data.sql",
      migration010,
      migration013,
      migration014,
      migration015,
      migration016,
    ]);
    assert.ok(migrationIndex < migration014Index, "Migration 010 must precede migration 014");
    assert.ok(migration014Index < migration015Index, "Migration 015 must follow migration 014");
    assert.ok(migration015Index < migration016Index, "Migration 016 must follow migration 015");

    assert.deepEqual(
      await getEffectiveRightsColumns(client),
      effectiveRightsColumns
    );
  });
});

test("Migrations 010, 015, and 016 preserve the view while correcting implicit rights", async () => {
  await withDatabase(async (client) => {
    const fixtures = await createFixtures(client);
    const migration005 = await readFile(
      new URL("../migrations/005_gate_rights_by_approval.sql", import.meta.url),
      "utf8"
    );
    const migration010 = await readFile(
      new URL("../migrations/010_admin_implicit_effective_rights.sql", import.meta.url),
      "utf8"
    );
    const migration015 = await readFile(
      new URL("../migrations/015_superadmin_only_implicit_rights.sql", import.meta.url),
      "utf8"
    );
    const migration016 = await readFile(
      new URL("../migrations/016_lock_down_permission_rpc_writes.sql", import.meta.url),
      "utf8"
    );

    await client.query(migration005);
    const beforeMetadata = await getEffectiveRightsObjectMetadata(client);
    assert.deepEqual(await getEffectiveRightsColumns(client), effectiveRightsColumns);
    await client.query(`
      CREATE VIEW public.task8_effective_rights_dependency_probe AS
      SELECT user_id, right_code, granted
      FROM public.v_user_effective_rights
    `);
    const dependencyCountBefore = await getDependencyCount(client);
    assert.ok(dependencyCountBefore > 0, "Probe view must depend on the target view");

    const beforeRows = await client.query(`
      SELECT COUNT(*)::INTEGER AS row_count,
             COUNT(*) FILTER (WHERE granted)::INTEGER AS granted_count
      FROM public.task8_effective_rights_dependency_probe
      WHERE user_id = $1
    `, [fixtures.adminId]);
    assert.deepEqual(beforeRows.rows[0], { row_count: 36, granted_count: 0 });

    await client.query(migration010);
    await client.query(migration015);
    await client.query(migration016);

    assert.deepEqual(await getEffectiveRightsColumns(client), effectiveRightsColumns);
    assert.deepEqual(await getEffectiveRightsObjectMetadata(client), beforeMetadata);
    assert.equal(
      await getDependencyCount(client),
      dependencyCountBefore,
      "Replacement must preserve the dependent view's catalog dependency"
    );
    const privileges = await client.query(`
      SELECT has_table_privilege('service_role', 'public.v_user_effective_rights', 'SELECT') AS service_role_can_select,
             has_table_privilege('anon', 'public.v_user_effective_rights', 'SELECT') AS anon_can_select,
             has_table_privilege('authenticated', 'public.v_user_effective_rights', 'SELECT') AS authenticated_can_select
    `);
    assert.deepEqual(privileges.rows[0], {
      service_role_can_select: true,
      anon_can_select: false,
      authenticated_can_select: false,
    });

    const afterRows = await client.query(`
      SELECT COUNT(*)::INTEGER AS row_count,
             COUNT(*) FILTER (WHERE granted)::INTEGER AS granted_count
      FROM public.task8_effective_rights_dependency_probe
      WHERE user_id = $1
    `, [fixtures.adminId]);
    assert.deepEqual(afterRows.rows[0], { row_count: 36, granted_count: 0 });
  });
});

test("SQL effective-rights rows match real hasRight() results", async () => {
  await withDatabase(async (client) => {
    const fixtures = await createFixtures(client);
    const customerAdd = fixtures.rights.find((right) => right.code === "CUSTOMER_ADD");
    const productAdd = fixtures.rights.find((right) => right.code === "PRODUCT_ADD");
    assert.ok(customerAdd);
    assert.ok(productAdd);

    for (const account of fixtures.accounts) {
      await assertSqlAndApplicationMatch(client, account.userId);
    }
    assert.equal((await getSqlRights(client, fixtures.superadminId)).filter((right) => right.granted).length, 36);
    assert.equal((await getSqlRights(client, fixtures.adminId)).filter((right) => right.granted).length, 0);
    let userRows = await getSqlRights(client, fixtures.userId);
    assert.equal(userRows.filter((right) => right.granted).length, 0);

    await client.query("SELECT set_config('app.user_id', $1, TRUE)", [
      String(fixtures.superadminId),
    ]);
    await client.query(
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.userId, customerAdd.id, fixtures.superadminId]
    );
    await assertSqlAndApplicationMatch(client, fixtures.userId);
    userRows = await getSqlRights(client, fixtures.userId);
    assert.equal(userRows.find((right) => right.right_code === "CUSTOMER_ADD")?.granted, true);

    await client.query(
      "UPDATE public.user_permission SET status = 'Inactive' WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, customerAdd.id]
    );
    await assertSqlAndApplicationMatch(client, fixtures.userId);
    userRows = await getSqlRights(client, fixtures.userId);
    assert.equal(userRows.find((right) => right.right_code === "CUSTOMER_ADD")?.granted, false);

    await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.adminId,
      [customerAdd.id]
    );
    await assertSqlAndApplicationMatch(client, fixtures.adminId);
    let adminRows = await getSqlRights(client, fixtures.adminId);
    assert.equal(adminRows.find((right) => right.right_code === "CUSTOMER_ADD")?.granted, true);
    await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.adminId,
      []
    );
    await assertSqlAndApplicationMatch(client, fixtures.adminId);
    adminRows = await getSqlRights(client, fixtures.adminId);
    assert.equal(adminRows.some((right) => right.granted), false);

    await client.query(
      "UPDATE public.user_permission SET status = 'Active' WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, customerAdd.id]
    );
    await assertSqlAndApplicationMatch(client, fixtures.userId);

    for (const [table, id, moduleCode, action] of [
      ["rights", customerAdd.id, customerAdd.module_code, customerAdd.action],
      ["module", null, customerAdd.module_code, customerAdd.action],
    ]) {
      const moduleResult = table === "module"
        ? await client.query("SELECT id FROM public.module WHERE code = $1", [moduleCode])
        : null;
      const targetId = table === "module" ? moduleResult.rows[0].id : id;
      const tableName = table === "rights" ? "rights" : "module";
      await client.query(`UPDATE public.${tableName} SET status = 'Inactive' WHERE id = $1`, [
        targetId,
      ]);

      for (const account of fixtures.accounts) {
        await assertSqlAndApplicationMatch(client, account.userId);
        const sqlRows = await getSqlRights(client, account.userId);
        assert.equal(
          sqlRows.some((right) =>
            table === "module"
              ? right.module_code === moduleCode
              : right.right_code === "CUSTOMER_ADD"
          ),
          false,
          `Inactive ${table} must have no view row for ${account.userId}`
        );
        const access = await getApplicationAccess(client, account.userId);
        assert.equal(access.status, "ok");
        assert.equal(hasRight(access, moduleCode, action), false);
        if (table === "module") {
          assert.equal(hasRight(access, moduleCode), false);
        }
      }

      await client.query(`UPDATE public.${tableName} SET status = 'Active' WHERE id = $1`, [
        targetId,
      ]);
    }
  });
});

test("loadDashboardAccess denies pending, rejected, inactive, and blocked fixtures", async () => {
  await withDatabase(async (client) => {
    const fixtures = await createFixtures(client);
    const customerAdd = fixtures.rights.find((right) => right.code === "CUSTOMER_ADD");
    await client.query("SELECT set_config('app.user_id', $1, TRUE)", [
      String(fixtures.superadminId),
    ]);
    await client.query(
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.userId, customerAdd.id, fixtures.superadminId]
    );

    const deniedStates = [
      ["Pending", "UPDATE public.app_user SET approval_status = 'Pending' WHERE id = $1"],
      ["Rejected", "UPDATE public.app_user SET approval_status = 'Rejected' WHERE id = $1"],
      ["Inactive", "UPDATE public.app_user SET status = 'Inactive' WHERE id = $1"],
      ["Blocked", "UPDATE public.app_user SET is_blocked = TRUE WHERE id = $1"],
    ];
    for (const [label, update] of deniedStates) {
      await client.query(update, [fixtures.userId]);
      const access = await loadDashboardAccess(
        await createDashboardAccessClient(client),
        authIds.user
      );
      assert.equal(access.status, "forbidden", `${label} account must be denied`);
      const sqlRights = await getSqlRights(client, fixtures.userId);
      if (label === "Inactive") {
        assert.equal(sqlRights.length, 0, "Inactive account must have no view rows");
      } else if (label === "Blocked") {
        assert.equal(sqlRights.length, 36, "Blocked account retains its view rows");
        const row = sqlRights.find((right) => right.right_code === "CUSTOMER_ADD");
        assert.equal(row?.is_blocked, true);
        assert.equal(row?.granted, false, "Blocked accounts must remain denied despite active grants");
      } else {
        assert.equal(sqlRights.length, 36, `${label} account retains its view rows`);
        assert.equal(sqlRights.some((right) => right.granted), false);
      }
      if (label === "Pending" || label === "Rejected" || label === "Inactive") {
        await client.query(
          "UPDATE public.app_user SET approval_status = 'Approved', status = 'Active' WHERE id = $1",
          [fixtures.userId]
        );
      } else {
        await client.query("UPDATE public.app_user SET is_blocked = FALSE WHERE id = $1", [
          fixtures.userId,
        ]);
      }
    }
  });
});

test("the approved Admin/Superadmin grant and revoke matrix is enforced by the trigger and RPC", async () => {
  await withDatabase(async (client) => {
    const fixtures = await createFixtures(client);
    const customerAdd = fixtures.rights.find((right) => right.code === "CUSTOMER_ADD");
    const productAdd = fixtures.rights.find((right) => right.code === "PRODUCT_ADD");
    assert.ok(customerAdd);
    assert.ok(productAdd);
    assert.notEqual(fixtures.secondarySuperadminId, fixtures.superadminId);

    const functionAccess = await client.query(`
      SELECT has_function_privilege(
               'service_role',
               'public.manage_user_permissions(bigint,bigint,bigint[])',
               'EXECUTE'
             ) AS service_role_can_execute,
             has_function_privilege(
               'anon',
               'public.manage_user_permissions(bigint,bigint,bigint[])',
               'EXECUTE'
             ) AS anon_can_execute,
             has_function_privilege(
               'authenticated',
               'public.manage_user_permissions(bigint,bigint,bigint[])',
               'EXECUTE'
             ) AS authenticated_can_execute
    `);
    assert.deepEqual(functionAccess.rows[0], {
      service_role_can_execute: true,
      anon_can_execute: false,
      authenticated_can_execute: false,
    });

    const functionMetadata = await client.query(`
      SELECT procedure.prosecdef AS security_definer,
             pg_catalog.pg_get_userbyid(procedure.proowner) AS owner,
             procedure.proconfig AS config
      FROM pg_catalog.pg_proc AS procedure
      JOIN pg_catalog.pg_namespace AS namespace
        ON namespace.oid = procedure.pronamespace
      WHERE namespace.nspname = 'public'
        AND procedure.proname = 'manage_user_permissions'
        AND procedure.oid =
            'public.manage_user_permissions(bigint,bigint,bigint[])'::regprocedure
    `);
    assert.equal(functionMetadata.rows.length, 1);
    assert.equal(functionMetadata.rows[0].security_definer, true);
    assert.equal(functionMetadata.rows[0].owner, "postgres");
    assert.ok(
      functionMetadata.rows[0].config?.includes("search_path=pg_catalog, public"),
      "The permission RPC must use its fixed search path"
    );

    const tablePrivileges = await client.query(`
      SELECT has_table_privilege('service_role', 'public.user_permission', 'SELECT') AS can_select,
             has_table_privilege('service_role', 'public.user_permission', 'INSERT') AS can_insert,
             has_table_privilege('service_role', 'public.user_permission', 'UPDATE') AS can_update,
             has_table_privilege('service_role', 'public.user_permission', 'DELETE') AS can_delete,
             has_table_privilege('service_role', 'public.user_permission', 'TRUNCATE') AS can_truncate
    `);
    assert.deepEqual(tablePrivileges.rows[0], {
      can_select: true,
      can_insert: false,
      can_update: false,
      can_delete: false,
      can_truncate: false,
    });

    const activeGrant = await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.userId,
      [customerAdd.id, productAdd.id]
    );
    assert.equal(activeGrant.rows[0].changed_count, 2);
    const grantedRows = await client.query(
      `SELECT right_id::TEXT AS right_id, status, granted_by::TEXT AS granted_by
       FROM public.user_permission WHERE user_id = $1 ORDER BY right_id`,
      [fixtures.userId]
    );
    assert.deepEqual(grantedRows.rows, [
      { right_id: customerAdd.id, status: "Active", granted_by: String(fixtures.superadminId) },
      { right_id: productAdd.id, status: "Active", granted_by: String(fixtures.superadminId) },
    ]);

    await expectServiceRolePrivilegeDenial(
      client,
      "service_role direct INSERT",
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.userId, customerAdd.id, fixtures.superadminId]
    );
    await expectServiceRolePrivilegeDenial(
      client,
      "service_role direct UPDATE",
      "UPDATE public.user_permission SET status = 'Inactive' WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, customerAdd.id]
    );
    await expectServiceRolePrivilegeDenial(
      client,
      "service_role direct DELETE",
      "DELETE FROM public.user_permission WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, customerAdd.id]
    );
    await expectServiceRolePrivilegeDenial(
      client,
      "service_role direct TRUNCATE",
      "TRUNCATE TABLE public.user_permission"
    );

    const repeatedGrant = await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.userId,
      [customerAdd.id, productAdd.id]
    );
    assert.equal(repeatedGrant.rows[0].changed_count, 0, "Saving unchanged rights is idempotent");

    const activeRevoke = await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.userId,
      []
    );
    assert.equal(activeRevoke.rows[0].changed_count, 2);
    const revokedRows = await client.query(
      "SELECT status FROM public.user_permission WHERE user_id = $1 ORDER BY right_id",
      [fixtures.userId]
    );
    assert.deepEqual(revokedRows.rows, [{ status: "Inactive" }, { status: "Inactive" }]);

    const mismatches = [];
    await client.query("SELECT set_config('app.user_id', $1, TRUE)", [String(fixtures.adminId)]);
    await client.query(
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.userId, productAdd.id, fixtures.adminId]
    );
    const directAdminGrant = await client.query(
      "SELECT granted_by::TEXT AS granted_by FROM public.user_permission WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, productAdd.id]
    );
    assert.deepEqual(directAdminGrant.rows, [{ granted_by: String(fixtures.adminId) }]);
    await client.query(
      "UPDATE public.user_permission SET status = 'Inactive' WHERE user_id = $1 AND right_id = $2",
      [fixtures.userId, productAdd.id]
    );
    await expectTriggerDenial(
      client,
      "Admin must not grant rights to an Admin target",
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.adminId, productAdd.id, fixtures.adminId],
      mismatches
    );
    await expectTriggerDenial(
      client,
      "Admin must not grant rights to a Superadmin target",
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.secondarySuperadminId, productAdd.id, fixtures.adminId],
      mismatches
    );

    const adminRpcGrant = await callPermissionRpc(
      client,
      fixtures.adminId,
      fixtures.userId,
      [productAdd.id]
    );
    assert.equal(adminRpcGrant.rows[0].changed_count, 1);
    const adminRpcRevoke = await callPermissionRpc(
      client,
      fixtures.adminId,
      fixtures.userId,
      []
    );
    assert.equal(adminRpcRevoke.rows[0].changed_count, 1);
    await expectRpcDenial(
      client,
      "Admin must not invoke the permission RPC for an Admin target",
      fixtures.adminId,
      fixtures.adminId,
      [productAdd.id],
      mismatches
    );
    await expectRpcDenial(
      client,
      "Admin must not invoke the permission RPC for a Superadmin target",
      fixtures.adminId,
      fixtures.secondarySuperadminId,
      [productAdd.id],
      mismatches
    );
    await expectRpcDenial(
      client,
      "Admin must not invoke the permission RPC to revoke rights from an Admin target",
      fixtures.adminId,
      fixtures.adminId,
      [],
      mismatches
    );

    await client.query("SELECT set_config('app.user_id', $1, TRUE)", [String(fixtures.userId)]);
    await expectTriggerDenial(
      client,
      "Regular User must not grant rights",
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.userId, productAdd.id, fixtures.userId],
      mismatches
    );
    for (const targetId of [
      fixtures.userId,
      fixtures.adminId,
      fixtures.secondarySuperadminId,
    ]) {
      await expectRpcDenial(
        client,
        "Regular User must not invoke the permission RPC for any target role",
        fixtures.userId,
        targetId,
        [productAdd.id],
        mismatches
      );
    }

    await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.adminId,
      [productAdd.id]
    );
    const adminGrant = await getSqlRights(client, fixtures.adminId);
    assert.equal(adminGrant.find((right) => right.right_code === "PRODUCT_ADD")?.granted, true);
    await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.adminId,
      []
    );
    const adminRevoke = await getSqlRights(client, fixtures.adminId);
    assert.equal(adminRevoke.some((right) => right.granted), false);
    await client.query("SELECT set_config('app.user_id', $1, TRUE)", [
      String(fixtures.superadminId),
    ]);
    await client.query(
      "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
      [fixtures.secondarySuperadminId, productAdd.id, fixtures.superadminId]
    );
    const superadminRpcGrant = await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.secondarySuperadminId,
      [productAdd.id]
    );
    assert.equal(superadminRpcGrant.rows[0].changed_count, 0);
    const superadminRpcRevoke = await callPermissionRpc(
      client,
      fixtures.superadminId,
      fixtures.secondarySuperadminId,
      []
    );
    assert.equal(superadminRpcRevoke.rows[0].changed_count, 1);

    const ineligibleStates = [
      [
        "Pending",
        "UPDATE public.app_user SET approval_status = 'Pending' WHERE id = $1",
        "UPDATE public.app_user SET approval_status = 'Approved' WHERE id = $1",
      ],
      [
        "Rejected",
        "UPDATE public.app_user SET approval_status = 'Rejected' WHERE id = $1",
        "UPDATE public.app_user SET approval_status = 'Approved' WHERE id = $1",
      ],
      [
        "Inactive",
        "UPDATE public.app_user SET status = 'Inactive' WHERE id = $1",
        "UPDATE public.app_user SET status = 'Active' WHERE id = $1",
      ],
      [
        "Blocked",
        "UPDATE public.app_user SET is_blocked = TRUE WHERE id = $1",
        "UPDATE public.app_user SET is_blocked = FALSE WHERE id = $1",
      ],
    ];
    for (const [targetRole, targetId] of [
      ["User", fixtures.userId],
      ["Admin", fixtures.adminId],
      ["Superadmin", fixtures.secondarySuperadminId],
    ]) {
      for (const [state, makeIneligible, restore] of ineligibleStates) {
        const label = `${state} ${targetRole}`;
        await callPermissionRpc(
          client,
          fixtures.superadminId,
          targetId,
          [customerAdd.id]
        );
        await client.query(makeIneligible, [targetId]);
        await client.query("SELECT set_config('app.user_id', $1, TRUE)", [
          String(fixtures.superadminId),
        ]);
        await expectTriggerDenial(
          client,
          `${label} must not receive a direct grant`,
          "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
          [targetId, productAdd.id, fixtures.superadminId],
          mismatches
        );
        await expectTriggerDenial(
          client,
          `${label} must not receive a direct status update`,
          "UPDATE public.user_permission SET status = 'Inactive' WHERE user_id = $1 AND right_id = $2",
          [targetId, customerAdd.id],
          mismatches
        );
        await expectRpcDenial(
          client,
          `${label} must not be assigned rights through the RPC`,
          fixtures.superadminId,
          targetId,
          [productAdd.id],
          mismatches
        );
        await client.query(restore, [targetId]);
      }
    }

    for (const [actorRole, actorId] of [
      ["Superadmin", fixtures.superadminId],
      ["Admin", fixtures.adminId],
    ]) {
      for (const [label, makeIneligible, restore] of [
        [
          "Inactive",
          "UPDATE public.app_user SET status = 'Inactive' WHERE id = $1",
          "UPDATE public.app_user SET status = 'Active' WHERE id = $1",
        ],
        [
          "Blocked",
          "UPDATE public.app_user SET is_blocked = TRUE WHERE id = $1",
          "UPDATE public.app_user SET is_blocked = FALSE WHERE id = $1",
        ],
        [
          "Pending",
          "UPDATE public.app_user SET approval_status = 'Pending' WHERE id = $1",
          "UPDATE public.app_user SET approval_status = 'Approved' WHERE id = $1",
        ],
        [
          "Rejected",
          "UPDATE public.app_user SET approval_status = 'Rejected' WHERE id = $1",
          "UPDATE public.app_user SET approval_status = 'Approved' WHERE id = $1",
        ],
      ]) {
        const roleLabel = `${label} ${actorRole}`;
        await callPermissionRpc(
          client,
          fixtures.superadminId,
          fixtures.userId,
          [customerAdd.id]
        );
        await client.query(makeIneligible, [actorId]);
        await client.query("SELECT set_config('app.user_id', $1, TRUE)", [String(actorId)]);
        await expectTriggerDenial(
          client,
          `${roleLabel} must not grant rights`,
          "INSERT INTO public.user_permission (user_id, right_id, granted_by) VALUES ($1, $2, $3)",
          [fixtures.userId, productAdd.id, actorId],
          mismatches
        );
        await expectTriggerDenial(
          client,
          `${roleLabel} must not revoke rights`,
          "UPDATE public.user_permission SET status = 'Inactive' WHERE user_id = $1 AND right_id = $2",
          [fixtures.userId, customerAdd.id],
          mismatches
        );
        await expectRpcDenial(
          client,
          `${roleLabel} must not invoke the permission RPC`,
          actorId,
          fixtures.userId,
          [productAdd.id],
          mismatches
        );
        await client.query(restore, [actorId]);
      }
    }

    assert.deepEqual(
      mismatches,
      [],
      `Grant/revoke policy violations: ${mismatches.join("; ")}`
    );
  });
});
