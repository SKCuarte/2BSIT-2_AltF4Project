-- Add audited, Admin/Superadmin-only restore operations for Sales records.
DO $preflight$
DECLARE
    expected_trigger RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.salesdetail') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL
        OR pg_catalog.to_regrole('service_role') IS NULL THEN
        RAISE EXCEPTION
            'Sales restore requires the existing lowercase Sales schema and service_role';
    END IF;

    IF pg_catalog.to_regprocedure(
        'public.restore_sales_header(text,uuid)'
    ) IS NOT NULL
        OR pg_catalog.to_regprocedure(
            'public.restore_sales_detail(text,text,uuid)'
        ) IS NOT NULL THEN
        RAISE EXCEPTION
            'A Sales restore function already exists; refusing to replace it';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('sales', 'public.trg_set_stamp()'),
            ('sales', 'public.trg_audit_log()'),
            ('salesdetail', 'public.trg_set_stamp()'),
            ('salesdetail', 'public.trg_audit_log()')
        ) AS required_triggers(table_name, function_signature)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid =
                pg_catalog.to_regclass('public.' || expected_trigger.table_name)
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure(expected_trigger.function_signature)
        ) THEN
            RAISE EXCEPTION
                'Sales restore requires the existing % trigger on public.%',
                expected_trigger.function_signature,
                expected_trigger.table_name;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'Sales restore requires the existing Sales Delete rights';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.restore_sales_header(
    p_transno TEXT,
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
    affected_count INTEGER;
BEGIN
    IF p_transno IS NULL
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR p_transno !~ '^TR[0-9]{6}$'
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Sales restore request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.id, actor.email, actor_role.name
    INTO actor_id, actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('Admin', 'Superadmin')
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
            'Only an active, approved Admin or Superadmin can restore sales'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The existing Delete Sale right is unavailable'
            USING ERRCODE = '42501';
    END IF;

    PERFORM 1
    FROM public.sales AS sale
    WHERE sale.transno = p_transno
      AND sale.is_deleted = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The inactive Sale could not be found'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);
    UPDATE public.sales
    SET is_deleted = FALSE
    WHERE transno = p_transno
      AND is_deleted = TRUE;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.restore_sales_header(TEXT, UUID) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.restore_sales_header(TEXT, UUID)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.restore_sales_header(TEXT, UUID)
    TO service_role;

COMMENT ON FUNCTION public.restore_sales_header(TEXT, UUID) IS
    'Restores an inactive Sales header for an active, approved Admin or Superadmin. Existing stamp and audit triggers record the actor. Callable only by service_role.';

CREATE FUNCTION public.restore_sales_detail(
    p_transno TEXT,
    p_prodcode TEXT,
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
    sale_is_deleted BOOLEAN;
    affected_count INTEGER;
BEGIN
    IF p_transno IS NULL
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR p_transno !~ '^TR[0-9]{6}$'
        OR p_prodcode IS NULL
        OR p_prodcode = ''
        OR p_prodcode <> pg_catalog.btrim(p_prodcode)
        OR pg_catalog.char_length(p_prodcode) > 6
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Sales Detail restore request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.id, actor.email
    INTO actor_id, actor_email
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('Admin', 'Superadmin')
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
            'Only an active, approved Admin or Superadmin can restore Sale Details'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The existing Delete Sale Detail right is unavailable'
            USING ERRCODE = '42501';
    END IF;

    SELECT sale.is_deleted
    INTO sale_is_deleted
    FROM public.sales AS sale
    WHERE sale.transno = p_transno
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The Sale could not be found'
            USING ERRCODE = 'P0002';
    END IF;
    IF sale_is_deleted THEN
        RAISE EXCEPTION
            'Restore the Sale before restoring its details'
            USING ERRCODE = '55000';
    END IF;

    PERFORM 1
    FROM public.salesdetail AS detail
    WHERE detail.transno = p_transno
      AND detail.prodcode = p_prodcode
      AND detail.is_deleted = TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The inactive Sale Detail could not be found'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);
    UPDATE public.salesdetail
    SET is_deleted = FALSE
    WHERE transno = p_transno
      AND prodcode = p_prodcode
      AND is_deleted = TRUE;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.restore_sales_detail(TEXT, TEXT, UUID) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.restore_sales_detail(TEXT, TEXT, UUID)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.restore_sales_detail(TEXT, TEXT, UUID)
    TO service_role;

COMMENT ON FUNCTION public.restore_sales_detail(TEXT, TEXT, UUID) IS
    'Restores an inactive Sales Detail under an active Sale for an active, approved Admin or Superadmin. Existing stamp and audit triggers record the actor. Callable only by service_role.';
