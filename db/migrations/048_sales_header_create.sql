BEGIN;

DO $preflight$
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
            'Sales header creation requires the lowercase Hope schema and service_role';
    END IF;

    IF pg_catalog.to_regprocedure(
        'public.create_sales_header(date, text, text, uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'public.create_sales_header already exists; refusing to replace it';
    END IF;

    IF pg_catalog.to_regprocedure('public.next_sales_transno()') IS NULL
        OR pg_catalog.to_regclass('public.sales_transno_seq') IS NULL THEN
        RAISE EXCEPTION
            'The existing Sales transaction number generator is required';
    END IF;

    IF pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.sales'::REGCLASS
              AND trigger_info.tgname = 'sales_biu_stamp'
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_set_stamp()')
        )
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.sales'::REGCLASS
              AND trigger_info.tgname = 'sales_aiu_audit'
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_audit_log()')
        ) THEN
        RAISE EXCEPTION
            'Sales header creation requires the existing Sales stamp and audit triggers';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.create_sales_header(
    p_salesdate DATE,
    p_custno TEXT,
    p_empno TEXT,
    p_actor_auth_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    v_app_user_id UUID;
    v_actor_email TEXT;
    v_role_name TEXT;
    v_sales_module_id BIGINT;
    v_sales_add_right_id BIGINT;
    v_transno VARCHAR(8);
    v_inserted public.sales%ROWTYPE;
BEGIN
    IF p_salesdate IS NULL THEN
        RAISE EXCEPTION 'Sales date is required.'
            USING ERRCODE = '22023';
    END IF;

    IF p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Authenticated actor is required.'
            USING ERRCODE = '42501';
    END IF;

    IF p_custno IS NULL
        OR pg_catalog.btrim(p_custno) = ''
        OR p_custno <> pg_catalog.btrim(p_custno)
        OR pg_catalog.char_length(p_custno) > 10 THEN
        RAISE EXCEPTION 'A valid Customer ID is required (maximum 10 characters).'
            USING ERRCODE = '22023';
    END IF;

    IF p_empno IS NULL
        OR pg_catalog.btrim(p_empno) = ''
        OR p_empno <> pg_catalog.btrim(p_empno)
        OR pg_catalog.char_length(p_empno) > 5 THEN
        RAISE EXCEPTION 'A valid Employee ID is required (maximum 5 characters).'
            USING ERRCODE = '22023';
    END IF;

    SELECT au.id, au.email, r.name
    INTO v_app_user_id, v_actor_email, v_role_name
    FROM public.app_user AS au
    JOIN public.role AS r
      ON r.id = au.role_id
    WHERE au.auth_user_id = p_actor_auth_user_id
      AND au.status = 'Active'
      AND au.approval_status = 'Approved'
      AND au.is_blocked = FALSE
      AND r.status = 'Active'
    LIMIT 1
    FOR UPDATE OF au;

    IF v_app_user_id IS NULL
        OR v_actor_email IS NULL
        OR pg_catalog.btrim(v_actor_email) = '' THEN
        RAISE EXCEPTION
            'The signed-in account is not an active, approved application user.'
            USING ERRCODE = '42501';
    END IF;

    SELECT m.id
    INTO v_sales_module_id
    FROM public.module AS m
    WHERE m.code = 'SALES'
      AND m.status = 'Active'
    LIMIT 1;

    IF v_sales_module_id IS NULL THEN
        RAISE EXCEPTION 'Sales module is unavailable.'
            USING ERRCODE = '42501';
    END IF;

    SELECT r.id
    INTO v_sales_add_right_id
    FROM public.rights AS r
    WHERE r.module_id = v_sales_module_id
      AND r.action = 'ADD_SALE'
      AND r.status = 'Active'
    LIMIT 1;

    IF v_sales_add_right_id IS NULL THEN
        RAISE EXCEPTION 'Add Sale permission is unavailable.'
            USING ERRCODE = '42501';
    END IF;

    IF v_role_name NOT IN ('Admin', 'Superadmin')
        AND NOT EXISTS (
            SELECT 1
            FROM public.user_permission AS up
            WHERE up.user_id = v_app_user_id
              AND up.right_id = v_sales_add_right_id
              AND up.status = 'Active'
        ) THEN
        RAISE EXCEPTION 'You do not have permission to add sales.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.customer AS c
        WHERE c.custno = p_custno
          AND c.is_deleted = FALSE
          AND c.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'The selected Customer is unavailable or inactive.'
            USING ERRCODE = '23503';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee AS e
        WHERE e.empno = p_empno
          AND e.is_deleted = FALSE
          AND e.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'The selected Employee is unavailable or inactive.'
            USING ERRCODE = '23503';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_actor_email, TRUE);

    v_transno := public.next_sales_transno();

    IF v_transno IS NULL
        OR v_transno !~ '^TR[0-9]{6}$'
        OR pg_catalog.char_length(v_transno) > 8 THEN
        RAISE EXCEPTION
            'The Sales transaction number generator returned an invalid number.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.sales (
        transno,
        salesdate,
        custno,
        empno
    )
    VALUES (
        v_transno,
        p_salesdate,
        p_custno,
        p_empno
    )
    RETURNING * INTO v_inserted;

    RETURN pg_catalog.jsonb_build_object(
        'transno', v_inserted.transno,
        'salesdate', v_inserted.salesdate,
        'custno', v_inserted.custno,
        'empno', v_inserted.empno,
        'is_deleted', v_inserted.is_deleted,
        'stamp', v_inserted.stamp
    );
END;
$function$;

ALTER FUNCTION public.create_sales_header(DATE, TEXT, TEXT, UUID)
    OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.create_sales_header(
    DATE, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.create_sales_header(
    DATE, TEXT, TEXT, UUID
) TO service_role;

COMMENT ON FUNCTION public.create_sales_header(DATE, TEXT, TEXT, UUID) IS
    'Creates a Sales header using the existing next_sales_transno generator after validating the active actor, SALES/ADD_SALE permission, active customer, and active employee. Callable only by service_role.';

COMMIT;