-- Add audited Sales header edit and soft-delete operations.
DO $preflight$
DECLARE
    expected_column RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.customer') IS NULL
        OR pg_catalog.to_regclass('public.employee') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regrole('service_role') IS NULL THEN
        RAISE EXCEPTION
            'Sales header CRUD requires the lowercase Hope schema and service_role';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('sales', 'transno'),
            ('sales', 'salesdate'),
            ('sales', 'custno'),
            ('sales', 'empno'),
            ('sales', 'is_deleted'),
            ('customer', 'custno'),
            ('customer', 'is_deleted'),
            ('customer', 'status'),
            ('employee', 'empno'),
            ('employee', 'is_deleted'),
            ('employee', 'status'),
            ('app_user', 'id'),
            ('app_user', 'email'),
            ('app_user', 'auth_user_id'),
            ('app_user', 'role_id'),
            ('app_user', 'status'),
            ('app_user', 'approval_status'),
            ('app_user', 'is_blocked'),
            ('role', 'id'),
            ('role', 'name'),
            ('role', 'status'),
            ('module', 'id'),
            ('module', 'code'),
            ('module', 'status'),
            ('rights', 'id'),
            ('rights', 'module_id'),
            ('rights', 'action'),
            ('rights', 'status'),
            ('user_permission', 'user_id'),
            ('user_permission', 'right_id'),
            ('user_permission', 'status')
        ) AS required_columns(table_name, column_name)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || expected_column.table_name)
              AND attribute.attname = expected_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION
                'Sales header CRUD requires column public.%.%',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure(
        'public.manage_sales_header(text,text,date,text,text,uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'public.manage_sales_header already exists; refusing to replace it';
    END IF;

    IF pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.sales'::REGCLASS
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_set_stamp()')
        )
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.sales'::REGCLASS
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_audit_log()')
        ) THEN
        RAISE EXCEPTION
            'Sales header CRUD requires the existing Sales stamp and audit triggers';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'EDIT_SALE'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'Sales header CRUD requires the existing Edit Sale and Delete Sale rights';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.manage_sales_header(
    p_action TEXT,
    p_transno TEXT,
    p_salesdate DATE,
    p_custno TEXT,
    p_empno TEXT,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_id UUID;
    actor_email TEXT;
    actor_role TEXT;
    required_action TEXT;
    required_right_id BIGINT;
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('EDIT', 'DELETE')
        OR p_transno IS NULL
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR p_transno !~ '^TR[0-9]{6}$'
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Sales header request'
            USING ERRCODE = '22023';
    END IF;

    IF p_action = 'EDIT' THEN
        required_action := 'EDIT_SALE';
        IF p_salesdate IS NULL
            OR p_custno IS NULL
            OR pg_catalog.btrim(p_custno) = ''
            OR p_custno <> pg_catalog.btrim(p_custno)
            OR pg_catalog.char_length(p_custno) > 10
            OR p_empno IS NULL
            OR pg_catalog.btrim(p_empno) = ''
            OR p_empno <> pg_catalog.btrim(p_empno)
            OR pg_catalog.char_length(p_empno) > 5 THEN
            RAISE EXCEPTION 'Invalid Sales header values'
                USING ERRCODE = '22023';
        END IF;
    ELSE
        required_action := 'DELETE_SALE';
        IF p_salesdate IS NOT NULL OR p_custno IS NOT NULL OR p_empno IS NOT NULL THEN
            RAISE EXCEPTION 'Invalid Sales header delete request'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    SELECT actor.id, actor.email, actor_role.name
    INTO actor_id, actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id = p_actor_auth_user_id
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_id IS NULL
        OR actor_email IS NULL
        OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION
            'The signed-in account is not an active, approved application user'
            USING ERRCODE = '42501';
    END IF;

    SELECT permission.id
    INTO required_right_id
    FROM public.module AS module
    JOIN public.rights AS permission
      ON permission.module_id = module.id
     AND permission.action = required_action
     AND permission.status = 'Active'
    WHERE module.code = 'SALES'
      AND module.status = 'Active'
    LIMIT 1;

    IF required_right_id IS NULL THEN
        RAISE EXCEPTION 'The requested Sales header action is unavailable'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role NOT IN ('Admin', 'Superadmin')
        AND NOT EXISTS (
            SELECT 1
            FROM public.user_permission AS assignment
            WHERE assignment.user_id = actor_id
              AND assignment.right_id = required_right_id
              AND assignment.status = 'Active'
        ) THEN
        RAISE EXCEPTION 'You do not have permission for this Sales action'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'EDIT' THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.customer AS customer
            WHERE customer.custno = p_custno
              AND customer.is_deleted = FALSE
              AND customer.status = 'Active'
        ) OR NOT EXISTS (
            SELECT 1
            FROM public.employee AS employee
            WHERE employee.empno = p_empno
              AND employee.is_deleted = FALSE
              AND employee.status = 'Active'
        ) THEN
            RAISE EXCEPTION 'Select an active Customer and Employee'
                USING ERRCODE = '23503';
        END IF;
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'EDIT' THEN
        UPDATE public.sales
        SET salesdate = p_salesdate,
            custno = p_custno,
            empno = p_empno
        WHERE transno = p_transno
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.sales
        SET is_deleted = TRUE
        WHERE transno = p_transno
          AND is_deleted = FALSE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    IF affected_count = 0 THEN
        RAISE EXCEPTION 'The active Sale could not be found'
            USING ERRCODE = 'P0002';
    END IF;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_sales_header(
    TEXT, TEXT, DATE, TEXT, TEXT, UUID
) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_sales_header(
    TEXT, TEXT, DATE, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_sales_header(
    TEXT, TEXT, DATE, TEXT, TEXT, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_sales_header(
    TEXT, TEXT, DATE, TEXT, TEXT, UUID
) IS
    'Edits or soft-deletes an active Sales header after checking the matching existing SALES right; existing stamp and audit triggers record the authenticated actor. Callable only by service_role.';
