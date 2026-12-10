export async function findAppUserRoleColumn(admin) {
  try {
    const { error: roleIdError } = await admin
      .from("app_user")
      .select("role_id")
      .limit(0);

    if (!roleIdError) return { roleColumn: "role_id", error: null };
    if (roleIdError.code !== "42703") {
      return { roleColumn: null, error: roleIdError };
    }

    const { error: roleError } = await admin
      .from("app_user")
      .select("role")
      .limit(0);

    return roleError
      ? { roleColumn: null, error: roleError }
      : { roleColumn: "role", error: null };
  } catch (error) {
    return { roleColumn: null, error };
  }
}

export async function findAppUserStatusColumn(admin) {
  try {
    const { error } = await admin
      .from("app_user")
      .select("status")
      .limit(0);

    if (!error) return { statusColumn: "status", error: null };
    if (error.code === "42703") return { statusColumn: null, error: null };
    return { statusColumn: null, error };
  } catch (error) {
    return { statusColumn: null, error };
  }
}

export async function findAuthorizationAccount(admin, authUserId) {
  const [roleSchema, statusSchema] = await Promise.all([
    findAppUserRoleColumn(admin),
    findAppUserStatusColumn(admin),
  ]);
  if (roleSchema.error || !roleSchema.roleColumn) {
    return {
      account: null,
      roleColumn: null,
      statusColumn: null,
      error: roleSchema.error ?? { code: "role_column_missing" },
    };
  }
  if (statusSchema.error) {
    return {
      account: null,
      roleColumn: roleSchema.roleColumn,
      statusColumn: null,
      error: statusSchema.error,
    };
  }

  const statusColumn = statusSchema.statusColumn;
  const columns = [
    "id",
    "first_name",
    "last_name",
    roleSchema.roleColumn,
    "is_blocked",
    "approval_status",
    ...(statusColumn ? [statusColumn] : []),
  ].join(", ");

  let result;
  try {
    result = await admin.from("app_user")
      .select(columns)
      .eq("auth_user_id", authUserId)
      .maybeSingle();
  } catch (error) {
    return {
      account: null,
      roleColumn: roleSchema.roleColumn,
      statusColumn,
      error,
    };
  }

  if (result.error) {
    return {
      account: null,
      roleColumn: roleSchema.roleColumn,
      statusColumn,
      error: result.error,
    };
  }
  const account = result.data
    ? {
        ...result.data,
        status: statusColumn ? result.data.status : "Active",
      }
    : null;
  return {
    account,
    roleColumn: roleSchema.roleColumn,
    statusColumn,
    error: null,
  };
}

export async function findActiveRoleId(admin, roleName) {
  const { data, error } = await admin
    .from("role")
    .select("id")
    .eq("name", roleName)
    .eq("status", "Active")
    .maybeSingle();

  return { roleId: data?.id ?? null, error };
}

export async function findActiveRoleName(admin, roleId) {
  const { data, error } = await admin
    .from("role")
    .select("name")
    .eq("id", roleId)
    .eq("status", "Active")
    .maybeSingle();

  return { roleName: data?.name ?? null, error };
}
