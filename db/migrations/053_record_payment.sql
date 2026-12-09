-- Add server-only payment recording for the existing lowercase professor schema.
DO $preflight$
DECLARE
    required_column RECORD;
    trigger_name TEXT;
    payment_id_max BIGINT;
BEGIN
    IF pg_catalog.to_regclass('public.payment') IS NULL
        OR pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.sales_active') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_sync_hopedb_status()') IS NULL
        OR pg_catalog.to_regrole('service_role') IS NULL
        OR pg_catalog.to_regrole('anon') IS NULL
        OR pg_catalog.to_regrole('authenticated') IS NULL THEN
        RAISE EXCEPTION
            'Payment recording requires the existing lowercase Sales schema, authorization, and audit objects';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = 'service_role'
          AND rolbypassrls
    ) THEN
        RAISE EXCEPTION
            'Payment recording requires the server-only service_role to bypass row-level security';
    END IF;

    FOR required_column IN
        SELECT *
        FROM (VALUES
            ('payment', 'orno'),
            ('payment', 'paydate'),
            ('payment', 'amount'),
            ('payment', 'transno'),
            ('payment', 'is_deleted'),
            ('payment', 'stamp'),
            ('sales', 'transno'),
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
                'Payment recording requires public.%.%',
                required_column.table_name, required_column.column_name;
        END IF;
    END LOOP;

    FOREACH trigger_name IN ARRAY ARRAY[
        'payment_aiu_audit',
        'payment_bd_block',
        'payment_biu_stamp',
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
                'Payment recording requires the existing enabled trigger %',
                trigger_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regclass('public.payment_orno_seq') IS NOT NULL
        OR pg_catalog.to_regclass('public.payment_request_idempotency') IS NOT NULL
        OR pg_catalog.to_regprocedure(
            'public.record_payment(text,date,numeric,uuid,uuid)'
        ) IS NOT NULL THEN
        RAISE EXCEPTION
            'Payment recording objects already exist; refusing to replace them';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno !~ '^OR[0-9]{6}$'
    ) THEN
        RAISE EXCEPTION
            'Existing payment receipt numbers do not match the verified OR###### format';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.payment
        WHERE is_deleted
    ) THEN
        RAISE EXCEPTION
            'Payment status migration requires existing soft-deleted payments to be reconciled first';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.sales
        WHERE is_deleted
    ) THEN
        RAISE EXCEPTION
            'Sales status migration requires existing soft-deleted sales to be reconciled first';
    END IF;

    SELECT COALESCE(MAX(pg_catalog.substr(orno, 3)::BIGINT), 0)
    INTO payment_id_max
    FROM public.payment;

    IF payment_id_max >= 999999 THEN
        RAISE EXCEPTION 'No OR###### payment identifiers remain';
    END IF;
END;
$preflight$;

ALTER TABLE public.sales
    ADD COLUMN status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CONSTRAINT sales_status_check
        CHECK (status IN ('Active', 'Inactive'));

CREATE TRIGGER sales_biu_sync_status
    BEFORE INSERT OR UPDATE ON public.sales
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_hopedb_status();

ALTER TABLE public.payment
    ADD COLUMN status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CONSTRAINT payment_status_check
        CHECK (status IN ('Active', 'Inactive'));

CREATE TRIGGER payment_biu_sync_status
    BEFORE INSERT OR UPDATE ON public.payment
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_hopedb_status();

ALTER TABLE public.payment ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.payment
    FROM PUBLIC, anon, authenticated;
REVOKE ALL PRIVILEGES ON TABLE public.payment_active
    FROM PUBLIC, anon, authenticated;

CREATE SEQUENCE public.payment_orno_seq
    AS BIGINT
    MINVALUE 1
    MAXVALUE 999999
    START WITH 1
    NO CYCLE;

DO $initialize_payment_orno$
DECLARE
    existing_max BIGINT;
BEGIN
    SELECT COALESCE(MAX(pg_catalog.substr(orno, 3)::BIGINT), 0)
    INTO existing_max
    FROM public.payment;

    PERFORM pg_catalog.setval(
        'public.payment_orno_seq'::REGCLASS,
        GREATEST(existing_max, 1),
        existing_max > 0
    );
END;
$initialize_payment_orno$;

CREATE TABLE public.payment_request_idempotency (
    request_id UUID PRIMARY KEY,
    auth_user_id UUID NOT NULL,
    transno VARCHAR(8) NOT NULL,
    paydate DATE NOT NULL,
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    orno VARCHAR(8) UNIQUE REFERENCES public.payment(orno) ON DELETE RESTRICT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.payment_request_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.payment_request_idempotency
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON SEQUENCE public.payment_orno_seq
    FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.record_payment(
    p_transno TEXT,
    p_paydate DATE,
    p_amount NUMERIC,
    p_actor_auth_user_id UUID,
    p_request_id UUID
)
RETURNS JSONB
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
    v_request public.payment_request_idempotency%ROWTYPE;
    v_payment_id BIGINT;
    v_database_max BIGINT;
    v_sequence_last BIGINT;
    v_orno VARCHAR(8);
    v_inserted public.payment%ROWTYPE;
BEGIN
    IF p_transno IS NULL
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR pg_catalog.btrim(p_transno) = ''
        OR pg_catalog.char_length(p_transno) > 8
        OR p_paydate IS NULL
        OR p_amount IS NULL
        OR p_amount <= 0
        OR p_amount > 99999999.99
        OR pg_catalog.scale(p_amount) > 2
        OR p_actor_auth_user_id IS NULL
        OR p_request_id IS NULL THEN
        RAISE EXCEPTION 'Invalid payment request'
            USING ERRCODE = '22023';
    END IF;

    SELECT account.id, account.email, account_role.name
    INTO v_actor_id, v_actor_email, v_actor_role
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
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
        RAISE EXCEPTION 'Only an eligible Admin or Superadmin may record payments'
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
        RAISE EXCEPTION 'Payments cannot be recorded against an inactive Sale'
            USING ERRCODE = '55000';
    END IF;

    INSERT INTO public.payment_request_idempotency (
        request_id, auth_user_id, transno, paydate, amount
    )
    VALUES (
        p_request_id, p_actor_auth_user_id, p_transno, p_paydate, p_amount
    )
    ON CONFLICT (request_id) DO NOTHING;

    SELECT *
    INTO v_request
    FROM public.payment_request_idempotency
    WHERE request_id = p_request_id
    FOR UPDATE;

    IF v_request.auth_user_id <> p_actor_auth_user_id
        OR v_request.transno <> p_transno
        OR v_request.paydate <> p_paydate
        OR v_request.amount <> p_amount THEN
        RAISE EXCEPTION 'The idempotency key was already used for a different payment'
            USING ERRCODE = '22023';
    END IF;

    IF v_request.orno IS NOT NULL THEN
        RETURN pg_catalog.jsonb_build_object(
            'orno', v_request.orno,
            'transno', v_request.transno,
            'paydate', v_request.paydate,
            'amount', v_request.amount::TEXT,
            'replayed', TRUE
        );
    END IF;

    PERFORM pg_catalog.set_config('app.username', v_actor_email, TRUE);
    PERFORM pg_catalog.pg_advisory_xact_lock(
        pg_catalog.hashtextextended('public.payment.orno', 0)
    );

    SELECT COALESCE(MAX(pg_catalog.substr(orno, 3)::BIGINT), 0)
    INTO v_database_max
    FROM public.payment;
    SELECT last_value INTO v_sequence_last FROM public.payment_orno_seq;

    IF v_database_max >= 999999 OR v_sequence_last >= 999999 THEN
        RAISE EXCEPTION 'No OR###### payment identifiers remain'
            USING ERRCODE = '22003';
    END IF;

    IF v_database_max > v_sequence_last THEN
        PERFORM pg_catalog.setval(
            'public.payment_orno_seq'::REGCLASS,
            v_database_max,
            TRUE
        );
    END IF;

    v_payment_id := pg_catalog.nextval('public.payment_orno_seq'::REGCLASS);
    v_orno := 'OR' || pg_catalog.lpad(v_payment_id::TEXT, 6, '0');

    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES (v_orno, p_paydate, p_amount, p_transno)
    RETURNING * INTO v_inserted;

    UPDATE public.payment_request_idempotency
    SET orno = v_inserted.orno
    WHERE request_id = p_request_id;

    RETURN pg_catalog.jsonb_build_object(
        'orno', v_inserted.orno,
        'transno', v_inserted.transno,
        'paydate', v_inserted.paydate,
        'amount', v_inserted.amount::TEXT,
        'replayed', FALSE
    );
END;
$function$;

ALTER FUNCTION public.record_payment(TEXT, DATE, NUMERIC, UUID, UUID)
    OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.record_payment(
    TEXT, DATE, NUMERIC, UUID, UUID
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_payment(
    TEXT, DATE, NUMERIC, UUID, UUID
) TO service_role;

COMMENT ON FUNCTION public.record_payment(TEXT, DATE, NUMERIC, UUID, UUID) IS
    'Creates an Active payment for an Active Sale, enforces Admin/Superadmin access, generates OR###### identifiers under an advisory lock, and returns the original payment for an identical idempotent retry. Payment stamp and audit triggers remain responsible for their existing behavior.';
