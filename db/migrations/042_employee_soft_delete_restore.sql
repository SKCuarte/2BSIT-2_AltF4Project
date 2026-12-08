-- Add actor-authorized Employee soft delete and restore operations.
-- Existing Employee Stamp, audit, child-check, and hard-delete triggers remain unchanged.
DO $preflight$
DECLARE
    expected_column RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.employee') IS NULL
        OR pg_catalog.to_regclass('public.jobhistory') IS NULL
        OR pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the existing Employee, child, and authorization tables';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('employee', 'empno', NULL::TEXT, NULL::BOOLEAN),
            ('employee', 'status', NULL::TEXT, NULL::BOOLEAN),
            ('employee', 'is_deleted', 'boolean', NULL::BOOLEAN),
            ('employee', 'sepdate', 'date', FALSE),
            ('employee', 'stamp', NULL::TEXT, NULL::BOOLEAN),
            ('jobhistory', 'empno', NULL::TEXT, NULL::BOOLEAN),
            ('jobhistory', 'is_deleted', 'boolean', NULL::BOOLEAN),
            ('sales', 'empno', NULL::TEXT, NULL::BOOLEAN),
            ('sales', 'is_deleted', 'boolean', NULL::BOOLEAN),
            ('audit_log', 'table_name', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'action', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'record_key', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'old_values', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'new_values', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'action_by', NULL::TEXT, NULL::BOOLEAN),
            ('audit_log', 'action_at', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'id', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'auth_user_id', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'email', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'role_id', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'status', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'approval_status', NULL::TEXT, NULL::BOOLEAN),
            ('app_user', 'is_blocked', 'boolean', NULL::BOOLEAN),
            ('role', 'id', NULL::TEXT, NULL::BOOLEAN),
            ('role', 'name', NULL::TEXT, NULL::BOOLEAN),
            ('role', 'status', NULL::TEXT, NULL::BOOLEAN),
            ('module', 'id', NULL::TEXT, NULL::BOOLEAN),
            ('module', 'code', NULL::TEXT, NULL::BOOLEAN),
            ('module', 'status', NULL::TEXT, NULL::BOOLEAN),
            ('rights', 'id', NULL::TEXT, NULL::BOOLEAN),
            ('rights', 'module_id', NULL::TEXT, NULL::BOOLEAN),
            ('rights', 'code', NULL::TEXT, NULL::BOOLEAN),
            ('rights', 'status', NULL::TEXT, NULL::BOOLEAN),
            ('user_permission', 'user_id', NULL::TEXT, NULL::BOOLEAN),
            ('user_permission', 'right_id', NULL::TEXT, NULL::BOOLEAN),
            ('user_permission', 'status', NULL::TEXT, NULL::BOOLEAN)
        ) AS required_columns(table_name, column_name, formatted_type, is_not_null)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || expected_column.table_name)
              AND attribute.attname = expected_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
              AND (
                  expected_column.formatted_type IS NULL
                  OR pg_catalog.format_type(
                      attribute.atttypid, attribute.atttypmod
                  ) = expected_column.formatted_type
              )
              AND (
                  expected_column.is_not_null IS NULL
                  OR attribute.attnotnull = expected_column.is_not_null
              )
        ) THEN
            RAISE EXCEPTION
                'Employee soft-delete RPC requires public.%.% with the expected nullability and type',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.employee'::regclass
          AND trigger_info.tgname = 'employee_bu_check'
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgtype = 19
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_check_children()')
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the enabled employee_bu_check trigger';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.employee'::regclass
          AND trigger_info.tgname = 'employee_biu_stamp'
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgtype = 23
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_set_stamp()')
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the enabled employee_biu_stamp trigger';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.employee'::regclass
          AND trigger_info.tgname = 'employee_bd_block'
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgtype = 11
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_block_hard_delete()')
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the enabled employee_bd_block trigger';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.employee'::regclass
          AND trigger_info.tgname = 'employee_aiu_audit'
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgtype = 21
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_audit_log()')
          AND trigger_info.tgargs =
              pg_catalog.decode('656d706e6f00', 'hex')
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the enabled employee_aiu_audit trigger with empno key argument';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS foreign_key
        WHERE foreign_key.conrelid = 'public.jobhistory'::regclass
          AND foreign_key.confrelid = 'public.employee'::regclass
          AND foreign_key.contype = 'f'
          AND foreign_key.confdeltype IN ('a', 'r')
          AND foreign_key.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.jobhistory'::regclass
                    AND attribute.attname = 'empno'
              )
          ]::SMALLINT[]
          AND foreign_key.confkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.employee'::regclass
                    AND attribute.attname = 'empno'
              )
          ]::SMALLINT[]
    ) OR NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS foreign_key
        WHERE foreign_key.conrelid = 'public.sales'::regclass
          AND foreign_key.confrelid = 'public.employee'::regclass
          AND foreign_key.contype = 'f'
          AND foreign_key.confdeltype IN ('a', 'r')
          AND foreign_key.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.sales'::regclass
                    AND attribute.attname = 'empno'
              )
          ]::SMALLINT[]
          AND foreign_key.confkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.employee'::regclass
                    AND attribute.attname = 'empno'
              )
          ]::SMALLINT[]
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires restrictive Employee foreign keys from Job History and Sales';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = 'EMPLOYEE_DELETE'
         AND permission.status = 'Active'
        WHERE module.code = 'HR'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'Employee soft-delete RPC requires the existing active HR EMPLOYEE_DELETE right';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.manage_employee_transition(
    p_action TEXT,
    p_empno TEXT,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('DELETE', 'RESTORE')
        OR p_empno IS NULL
        OR p_empno <> pg_catalog.btrim(p_empno)
        OR pg_catalog.btrim(p_empno) = ''
        OR pg_catalog.char_length(p_empno) > 5
        OR p_empno ~ '[[:cntrl:]]'
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Employee transition request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email, actor_role.name
    INTO actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this Employee transition'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = 'EMPLOYEE_DELETE'
         AND permission.status = 'Active'
        WHERE module.code = 'HR'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Employee Delete action is unavailable'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role = 'User' AND NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS assignment
        JOIN public.rights AS permission
          ON permission.id = assignment.right_id
         AND permission.code = 'EMPLOYEE_DELETE'
         AND permission.status = 'Active'
        JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'HR'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the Employee Delete right'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE'
        AND actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Only administrators can restore Employees'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'DELETE' THEN
        UPDATE public.employee AS target
        SET is_deleted = TRUE,
            status = 'Inactive'
        WHERE target.empno = p_empno
          AND target.status = 'Active'
          AND target.is_deleted = FALSE;
    ELSE
        UPDATE public.employee AS target
        SET is_deleted = FALSE,
            status = 'Active'
        WHERE target.empno = p_empno
          AND target.status = 'Inactive'
          AND target.is_deleted = TRUE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_employee_transition(TEXT, TEXT, UUID)
    OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.manage_employee_transition(
    TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_employee_transition(
    TEXT, TEXT, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_employee_transition(TEXT, TEXT, UUID) IS
    'Performs actor-authorized Employee soft delete and administrator-only restore through existing Employee triggers; never changes Separation Date or related records.';
