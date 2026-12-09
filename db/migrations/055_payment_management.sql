-- Add audited, Admin/Superadmin-only payment edit, soft-delete, and restore operations.
DO $preflight$
DECLARE
    required_column RECORD;
    trigger_name TEXT;
BEGIN
    IF pg_catalog.to_regclass('public.payment') IS NULL
        OR pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regrole('service_role') IS NULL THEN
        RAISE EXCEPTION
            'Payment management requires the existing lowercase Sales schema and service_role';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = 'service_role'
          AND rolbypassrls
    ) THEN
        RAISE EXCEPTION
            'Payment management requires the server-only service_role to bypass row-level security';
    END IF;

    FOR required_column IN
        SELECT *
        FROM (VALUES
            ('payment', 'orno'),
            ('payment', 'paydate'),
            ('payment', 'amount'),
            ('payment', 'transno'),
            ('payment', 'status'),
            ('payment', 'is_deleted'),
            ('sales', 'transno'),
            ('sales', 'status'),
            ('sales', 'is_deleted'),
            ('app_user', 'auth_user_id'),
            ('app_user', 'email'),
            ('app_user', 'role_id'),
            ('app_user', 'status'),
            ('app_user', 'approval_status'),
            ('app_user', 'is_blocked'),
            ('role', 'name'),
            ('role', 'status'),
            ('module', 'code'),
            ('module', 'status')
        ) AS columns(table_name, column_name)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || required_column.table_name)
              AND attribute.attname = required_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION
                'Payment management requires public.%.%',
                required_column.table_name, required_column.column_name;
        END IF;
    END LOOP;

    FOREACH trigger_name IN ARRAY ARRAY[
        'payment_aiu_audit',
        'payment_bd_block',
        'payment_biu_stamp',
        'payment_biu_sync_status',
        'payment_bu_check'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.payment'::REGCLASS
              AND trigger_info.tgname = trigger_name
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
        ) THEN
            RAISE EXCEPTION
                'Payment management requires the existing enabled trigger %',
                trigger_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure(
        'public.manage_payment(text,text,text,date,numeric,uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Payment management function already exists; refusing to replace it';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.manage_payment(
    p_action TEXT,
    p_transno TEXT,
    p_orno TEXT,
    p_paydate DATE,
    p_amount NUMERIC,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    v_actor_id UUID;
    v_actor_email TEXT;
    v_actor_role TEXT;
    v_sale_status TEXT;
    v_sale_deleted BOOLEAN;
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('EDIT', 'DELETE', 'RESTORE')
        OR p_transno IS NULL
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR p_transno !~ '^TR[0-9]{6}$'
        OR p_orno IS NULL
        OR p_orno <> pg_catalog.btrim(p_orno)
        OR p_orno !~ '^OR[0-9]{6}$'
        OR p_actor_auth_user_id IS NULL
        OR (
            p_action = 'EDIT'
            AND (
                p_paydate IS NULL
                OR p_amount IS NULL
                OR p_amount <= 0
                OR p_amount > 99999999.99
                OR pg_catalog.scale(p_amount) > 2
            )
        )
        OR (
            p_action IN ('DELETE', 'RESTORE')
            AND (p_paydate IS NOT NULL OR p_amount IS NOT NULL)
        ) THEN
        RAISE EXCEPTION 'Invalid payment management request'
            USING ERRCODE = '22023';
    END IF;

    SELECT account.id, account.email, account_role.name
    INTO v_actor_id, v_actor_email, v_actor_role
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
     AND account_role.name IN ('Admin', 'Superadmin')
     AND account_role.status = 'Active'
    WHERE account.auth_user_id = p_actor_auth_user_id
      AND account.status = 'Active'
      AND account.approval_status = 'Approved'
      AND account.is_blocked = FALSE
    FOR UPDATE OF account;

    IF v_actor_id IS NULL
        OR v_actor_email IS NULL
        OR pg_catalog.btrim(v_actor_email) = ''
        OR v_actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION
            'Only an eligible Admin or Superadmin may manage payments'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module
        WHERE code = 'SALES'
          AND status = 'Active'
    ) THEN
        RAISE EXCEPTION 'Sales module is unavailable'
            USING ERRCODE = '42501';
    END IF;

    SELECT sale.status, sale.is_deleted
    INTO v_sale_status, v_sale_deleted
    FROM public.sales AS sale
    WHERE sale.transno = p_transno
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The selected Sale could not be found'
            USING ERRCODE = 'P0002';
    END IF;
    IF v_sale_deleted OR v_sale_status <> 'Active' THEN
        RAISE EXCEPTION
            'Payments cannot be changed for an inactive Sale'
            USING ERRCODE = '55000';
    END IF;

    IF p_action = 'EDIT' THEN
        PERFORM 1
        FROM public.payment AS payment
        WHERE payment.orno = p_orno
          AND payment.transno = p_transno
          AND payment.is_deleted = FALSE
        FOR UPDATE;
    ELSIF p_action = 'DELETE' THEN
        PERFORM 1
        FROM public.payment AS payment
        WHERE payment.orno = p_orno
          AND payment.transno = p_transno
          AND payment.is_deleted = FALSE
        FOR UPDATE;
    ELSE
        PERFORM 1
        FROM public.payment AS payment
        WHERE payment.orno = p_orno
          AND payment.transno = p_transno
          AND payment.is_deleted = TRUE
        FOR UPDATE;
    END IF;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'The payment is not available for the requested operation'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_actor_email, TRUE);
    IF p_action = 'EDIT' THEN
        UPDATE public.payment
        SET paydate = p_paydate,
            amount = p_amount
        WHERE orno = p_orno
          AND transno = p_transno
          AND is_deleted = FALSE;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.payment
        SET is_deleted = TRUE
        WHERE orno = p_orno
          AND transno = p_transno
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.payment
        SET is_deleted = FALSE
        WHERE orno = p_orno
          AND transno = p_transno
          AND is_deleted = TRUE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_payment(
    TEXT, TEXT, TEXT, DATE, NUMERIC, UUID
) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_payment(
    TEXT, TEXT, TEXT, DATE, NUMERIC, UUID
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_payment(
    TEXT, TEXT, TEXT, DATE, NUMERIC, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_payment(
    TEXT, TEXT, TEXT, DATE, NUMERIC, UUID
) IS
    'Edits, soft-deletes, or restores a payment for an active Sale, enforces active Admin/Superadmin access, and relies on existing payment status, stamp, audit, and hard-delete triggers. Callable only by service_role.';
