DO $$
DECLARE
    app_user_id_type TEXT;
    role_column TEXT;
BEGIN
    IF to_regrole('service_role') IS NULL
       OR to_regrole('anon') IS NULL
       OR to_regrole('authenticated') IS NULL
    THEN
        RAISE EXCEPTION 'Supabase API roles are required before creating approval notifications';
    END IF;

    SELECT format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND NOT attribute.attisdropped;

    IF app_user_id_type IS NULL OR app_user_id_type NOT IN ('bigint', 'uuid') THEN
        RAISE EXCEPTION 'Unsupported public.app_user.id type for approval notifications: %', app_user_id_type;
    END IF;

    SELECT attribute.attname
    INTO role_column
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname IN ('role_id', 'role')
      AND NOT attribute.attisdropped
    ORDER BY CASE attribute.attname WHEN 'role_id' THEN 0 ELSE 1 END
    LIMIT 1;

    IF role_column IS NULL THEN
        RAISE EXCEPTION 'public.app_user requires role_id or role for approval authorization';
    END IF;
    IF role_column = 'role_id' AND to_regclass('public.role') IS NULL THEN
        RAISE EXCEPTION 'public.role is required when app_user.role_id is used';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.app_user'::regclass
          AND attribute.attname IN (
              'auth_user_id', 'email', 'first_name', 'approval_status',
              'email_verified_at', 'is_blocked', 'status'
          )
          AND NOT attribute.attisdropped
        GROUP BY attribute.attrelid
        HAVING COUNT(*) = 7
    ) THEN
        RAISE EXCEPTION 'public.app_user is missing columns required for approval notification setup';
    END IF;

    EXECUTE format($ddl$
        CREATE TABLE public.approval_notification_outbox (
            event_id UUID PRIMARY KEY,
            app_user_id %s NOT NULL
                REFERENCES public.app_user(id) ON DELETE RESTRICT,
            event_type VARCHAR(32) NOT NULL
                CHECK (event_type = 'registration_approved'),
            status VARCHAR(12) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'sending', 'retryable', 'sent', 'closed')),
            attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
            next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            lease_id UUID,
            lease_expires_at TIMESTAMPTZ,
            last_attempt_at TIMESTAMPTZ,
            sent_at TIMESTAMPTZ,
            last_error_code VARCHAR(64)
                CHECK (last_error_code IS NULL OR last_error_code ~ '^[A-Za-z0-9_-]{1,64}$'),
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (app_user_id, event_type)
        )
    $ddl$, app_user_id_type);

    EXECUTE format($ddl$
        CREATE TABLE public.approval_setup_token (
            event_id UUID PRIMARY KEY
                REFERENCES public.approval_notification_outbox(event_id) ON DELETE RESTRICT,
            app_user_id %s NOT NULL UNIQUE
                REFERENCES public.app_user(id) ON DELETE RESTRICT,
            token_hash BYTEA NOT NULL UNIQUE
                CHECK (octet_length(token_hash) = 32),
            generation INTEGER NOT NULL DEFAULT 0 CHECK (generation >= 0),
            expires_at TIMESTAMPTZ NOT NULL,
            used_at TIMESTAMPTZ,
            revoked_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK (expires_at > created_at)
        )
    $ddl$, app_user_id_type);
END;
$$;

CREATE INDEX idx_approval_notification_retry
    ON public.approval_notification_outbox (status, next_attempt_at, lease_expires_at);

COMMENT ON TABLE public.approval_notification_outbox IS
    'Transactional approval notification jobs. Contains no password setup token material.';
COMMENT ON TABLE public.approval_setup_token IS
    'One setup token digest per approved account. Raw tokens are derived only in the application process and never stored.';
COMMENT ON COLUMN public.approval_setup_token.token_hash IS
    'Exactly 32 SHA-256 digest bytes; redeeming tokens are compared and consumed under a row lock.';

ALTER TABLE public.approval_notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_setup_token ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE
    public.approval_notification_outbox,
    public.approval_setup_token
FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.approve_user_registration_with_notification(
    p_app_user_id TEXT,
    p_event_id UUID,
    p_token_hash_hex TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    role_column TEXT;
    role_predicate TEXT;
    status_assignment TEXT := '';
    approved_account RECORD;
BEGIN
    IF p_event_id IS NULL
       OR p_token_hash_hex !~ '^[0-9a-f]{64}$'
    THEN
        RAISE EXCEPTION 'Invalid approval notification input'
            USING ERRCODE = '22023';
    END IF;

    SELECT attribute.attname
    INTO role_column
    FROM pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname IN ('role_id', 'role')
      AND NOT attribute.attisdropped
    ORDER BY CASE attribute.attname WHEN 'role_id' THEN 0 ELSE 1 END
    LIMIT 1;

    IF role_column = 'role_id' THEN
        role_predicate :=
            'EXISTS (SELECT 1 FROM public.role AS account_role ' ||
            'WHERE account_role.id = account.role_id ' ||
            'AND account_role.name = ''User'' AND account_role.status = ''Active'')';
    ELSIF role_column = 'role' THEN
        role_predicate := 'account.role = ''User''';
    ELSE
        RAISE EXCEPTION 'public.app_user requires role_id or role';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.app_user'::regclass
          AND attribute.attname = 'status'
          AND NOT attribute.attisdropped
    ) THEN
        status_assignment := ', status = ''Active''';
    END IF;

    EXECUTE format(
        'UPDATE public.app_user AS account ' ||
        'SET approval_status = ''Approved''%s ' ||
        'WHERE account.id::text = $1 ' ||
        'AND account.approval_status = ''Pending'' ' ||
        'AND account.email_verified_at IS NOT NULL ' ||
        'AND %s ' ||
        'RETURNING account.id::text, account.email, account.first_name, account.is_blocked',
        status_assignment,
        role_predicate
    )
    INTO approved_account
    USING p_app_user_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    EXECUTE
        'INSERT INTO public.approval_notification_outbox ' ||
        '(event_id, app_user_id, event_type) ' ||
        'SELECT $1, account.id, ''registration_approved'' ' ||
        'FROM public.app_user AS account WHERE account.id::text = $2'
    USING p_event_id, p_app_user_id;

    EXECUTE
        'INSERT INTO public.approval_setup_token ' ||
        '(event_id, app_user_id, token_hash, expires_at) ' ||
        'SELECT $1, account.id, decode($3, ''hex''), CURRENT_TIMESTAMP + INTERVAL ''24 hours'' ' ||
        'FROM public.app_user AS account WHERE account.id::text = $2'
    USING p_event_id, p_app_user_id, p_token_hash_hex;

    RETURN jsonb_build_object(
        'event_id', p_event_id,
        'app_user_id', approved_account.id,
        'email', approved_account.email,
        'first_name', approved_account.first_name,
        'was_blocked', approved_account.is_blocked
    );
END;
$$;

CREATE FUNCTION public.claim_approval_notification(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    claimed_event UUID;
    new_lease UUID := gen_random_uuid();
    job RECORD;
BEGIN
    SELECT outbox.event_id
    INTO claimed_event
    FROM public.approval_notification_outbox AS outbox
    WHERE outbox.event_id = p_event_id
      AND (
          (
              outbox.status IN ('pending', 'retryable')
              AND outbox.next_attempt_at <= CURRENT_TIMESTAMP
          )
          OR (
              outbox.status = 'sending'
              AND outbox.lease_expires_at <= CURRENT_TIMESTAMP
          )
          OR (
              outbox.status = 'sent'
              AND EXISTS (
                  SELECT 1
                  FROM public.approval_setup_token AS expired_token
                  WHERE expired_token.event_id = outbox.event_id
                    AND expired_token.expires_at <= CURRENT_TIMESTAMP
                    AND expired_token.used_at IS NULL
                    AND expired_token.revoked_at IS NULL
              )
          )
      )
    FOR UPDATE SKIP LOCKED;

    IF claimed_event IS NULL THEN
        RETURN NULL;
    END IF;

    UPDATE public.approval_notification_outbox
    SET status = 'sending',
        attempts = attempts + 1,
        last_attempt_at = CURRENT_TIMESTAMP,
        lease_id = new_lease,
        lease_expires_at = CURRENT_TIMESTAMP + INTERVAL '5 minutes',
        updated_at = CURRENT_TIMESTAMP
    WHERE event_id = claimed_event;

    SELECT
        outbox.event_id,
        outbox.app_user_id::text AS app_user_id,
        outbox.attempts,
        outbox.lease_id,
        token.generation,
        token.expires_at,
        encode(token.token_hash, 'hex') AS token_hash_hex,
        token.used_at,
        token.revoked_at,
        account.email,
        account.first_name
    INTO job
    FROM public.approval_notification_outbox AS outbox
    JOIN public.approval_setup_token AS token
      ON token.event_id = outbox.event_id
    JOIN public.app_user AS account
      ON account.id = outbox.app_user_id
    WHERE outbox.event_id = claimed_event
      AND account.approval_status = 'Approved';

    IF NOT FOUND THEN
        UPDATE public.approval_notification_outbox
        SET status = 'closed',
            lease_id = NULL,
            lease_expires_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE event_id = claimed_event;
        RETURN NULL;
    END IF;

    IF job.used_at IS NOT NULL OR job.revoked_at IS NOT NULL THEN
        UPDATE public.approval_notification_outbox
        SET status = 'closed',
            lease_id = NULL,
            lease_expires_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE event_id = claimed_event;
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'event_id', job.event_id,
        'app_user_id', job.app_user_id,
        'attempts', job.attempts,
        'lease_id', job.lease_id,
        'generation', job.generation,
        'expires_at', job.expires_at,
        'needs_rotation', job.expires_at <= CURRENT_TIMESTAMP + INTERVAL '5 minutes',
        'token_hash_hex', job.token_hash_hex,
        'email', job.email,
        'first_name', job.first_name
    );
END;
$$;

CREATE FUNCTION public.rotate_expired_approval_setup_token(
    p_event_id UUID,
    p_lease_id UUID,
    p_expected_generation INTEGER,
    p_token_hash_hex TEXT
)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    rotated_expiry TIMESTAMPTZ;
BEGIN
    IF p_token_hash_hex !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'Invalid setup token rotation input'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.approval_setup_token AS token
    SET token_hash = decode(p_token_hash_hex, 'hex'),
        generation = generation + 1,
        expires_at = CURRENT_TIMESTAMP + INTERVAL '24 hours'
    FROM public.approval_notification_outbox AS outbox
    WHERE token.event_id = p_event_id
      AND token.event_id = outbox.event_id
      AND outbox.status = 'sending'
      AND outbox.lease_id = p_lease_id
      AND outbox.lease_expires_at > CURRENT_TIMESTAMP
      AND token.generation = p_expected_generation
      AND token.expires_at <= CURRENT_TIMESTAMP + INTERVAL '5 minutes'
      AND token.used_at IS NULL
      AND token.revoked_at IS NULL
    RETURNING token.expires_at INTO rotated_expiry;

    RETURN rotated_expiry;
END;
$$;

CREATE FUNCTION public.complete_approval_notification(
    p_event_id UUID,
    p_lease_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE public.approval_notification_outbox
    SET status = 'sent',
        sent_at = CURRENT_TIMESTAMP,
        lease_id = NULL,
        lease_expires_at = NULL,
        last_error_code = NULL,
        updated_at = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND status = 'sending'
      AND lease_id = p_lease_id;

    RETURN FOUND;
END;
$$;

CREATE FUNCTION public.fail_approval_notification(
    p_event_id UUID,
    p_lease_id UUID,
    p_error_code TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    UPDATE public.approval_notification_outbox
    SET status = 'retryable',
        next_attempt_at = CURRENT_TIMESTAMP + make_interval(
            secs => LEAST(60 * power(2::NUMERIC, LEAST(attempts, 9)), 21600)::INTEGER
        ),
        lease_id = NULL,
        lease_expires_at = NULL,
        last_error_code = CASE
            WHEN p_error_code ~ '^[A-Za-z0-9_-]{1,64}$' THEN p_error_code
            ELSE 'delivery_failed'
        END,
        updated_at = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND status = 'sending'
      AND lease_id = p_lease_id;

    RETURN FOUND;
END;
$$;

CREATE FUNCTION public.list_retryable_approval_notifications()
RETURNS TABLE (
    event_id UUID,
    app_user_id TEXT,
    first_name TEXT,
    email TEXT,
    status TEXT,
    attempts INTEGER,
    next_attempt_at TIMESTAMPTZ,
    last_error_code TEXT,
    can_retry BOOLEAN
)
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT
        outbox.event_id,
        outbox.app_user_id::text,
        account.first_name::text,
        account.email::text,
        outbox.status::text,
        outbox.attempts,
        outbox.next_attempt_at,
        outbox.last_error_code::text,
        (
            (
                outbox.status IN ('pending', 'retryable')
                AND outbox.next_attempt_at <= CURRENT_TIMESTAMP
            )
            OR (
                outbox.status = 'sending'
                AND outbox.lease_expires_at <= CURRENT_TIMESTAMP
            )
            OR (
                outbox.status = 'sent'
                AND EXISTS (
                    SELECT 1
                    FROM public.approval_setup_token AS expired_token
                    WHERE expired_token.event_id = outbox.event_id
                      AND expired_token.expires_at <= CURRENT_TIMESTAMP
                      AND expired_token.used_at IS NULL
                      AND expired_token.revoked_at IS NULL
                )
            )
        )
    FROM public.approval_notification_outbox AS outbox
    JOIN public.approval_setup_token AS token
      ON token.event_id = outbox.event_id
    JOIN public.app_user AS account
      ON account.id = outbox.app_user_id
    WHERE outbox.event_type = 'registration_approved'
      AND token.used_at IS NULL
      AND token.revoked_at IS NULL
      AND (
          outbox.status IN ('pending', 'retryable')
          OR (
              outbox.status = 'sending'
              AND outbox.lease_expires_at <= CURRENT_TIMESTAMP
          )
          OR (
              outbox.status = 'sent'
              AND EXISTS (
                  SELECT 1
                  FROM public.approval_setup_token AS expired_token
                  WHERE expired_token.event_id = outbox.event_id
                    AND expired_token.expires_at <= CURRENT_TIMESTAMP
                    AND expired_token.used_at IS NULL
                    AND expired_token.revoked_at IS NULL
              )
          )
      )
    ORDER BY outbox.next_attempt_at, outbox.created_at;
$$;

CREATE FUNCTION public.get_approval_setup_token(p_event_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    token RECORD;
BEGIN
    SELECT
        setup.event_id,
        setup.app_user_id::text AS app_user_id,
        account.auth_user_id,
        encode(setup.token_hash, 'hex') AS token_hash_hex,
        setup.generation,
        setup.expires_at,
        setup.used_at,
        setup.revoked_at,
        account.status,
        account.approval_status,
        account.is_blocked,
        account.email_verified_at
    INTO token
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    WHERE setup.event_id = p_event_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    RETURN to_jsonb(token);
END;
$$;

CREATE FUNCTION public.redeem_approval_setup_token(
    p_event_id UUID,
    p_generation INTEGER,
    p_token_hash_hex TEXT,
    p_reservation_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    auth_identity UUID;
    token_user_id TEXT;
BEGIN
    IF p_token_hash_hex !~ '^[0-9a-f]{64}$'
       OR p_reservation_id IS NULL
    THEN
        RETURN NULL;
    END IF;

    SELECT account.auth_user_id, setup.app_user_id::text
    INTO auth_identity, token_user_id
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    WHERE setup.event_id = p_event_id
      AND setup.generation = p_generation
      AND setup.token_hash = decode(p_token_hash_hex, 'hex')
      AND setup.expires_at > CURRENT_TIMESTAMP
      AND setup.used_at IS NULL
      AND setup.revoked_at IS NULL
      AND account.status = 'Active'
      AND account.approval_status = 'Approved'
      AND account.is_blocked = FALSE
      AND account.email_verified_at IS NOT NULL
    FOR UPDATE OF setup, account;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    IF public.reserve_password_setup(auth_identity, p_reservation_id) IS DISTINCT FROM TRUE THEN
        RETURN NULL;
    END IF;

    UPDATE public.approval_setup_token
    SET used_at = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND generation = p_generation
      AND token_hash = decode(p_token_hash_hex, 'hex')
      AND used_at IS NULL
      AND revoked_at IS NULL
      AND expires_at > CURRENT_TIMESTAMP;

    IF NOT FOUND THEN
        PERFORM public.release_password_setup(auth_identity, p_reservation_id);
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'auth_user_id', auth_identity,
        'app_user_id', token_user_id,
        'reservation_id', p_reservation_id
    );
END;
$$;

CREATE FUNCTION public.revoke_approval_setup_token(p_event_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    revoked BOOLEAN;
BEGIN
    UPDATE public.approval_setup_token
    SET revoked_at = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND used_at IS NULL
      AND revoked_at IS NULL;

    revoked := FOUND;
    IF revoked THEN
        UPDATE public.approval_notification_outbox
        SET status = 'closed',
            lease_id = NULL,
            lease_expires_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE event_id = p_event_id
          AND status <> 'sent';
    END IF;

    RETURN revoked;
END;
$$;

CREATE FUNCTION public.has_approval_setup_token(p_auth_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.approval_setup_token AS token
        JOIN public.app_user AS account
          ON account.id = token.app_user_id
        WHERE account.auth_user_id = p_auth_user_id
    );
$$;

REVOKE ALL ON FUNCTION public.approve_user_registration_with_notification(TEXT, UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_approval_notification(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rotate_expired_approval_setup_token(UUID, UUID, INTEGER, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_approval_notification(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.fail_approval_notification(UUID, UUID, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_retryable_approval_notifications()
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_approval_setup_token(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_approval_setup_token(UUID, INTEGER, TEXT, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revoke_approval_setup_token(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.has_approval_setup_token(UUID)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.approve_user_registration_with_notification(TEXT, UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_approval_notification(UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.rotate_expired_approval_setup_token(UUID, UUID, INTEGER, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_approval_notification(UUID, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_approval_notification(UUID, UUID, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.list_retryable_approval_notifications()
    TO service_role;
GRANT EXECUTE ON FUNCTION public.get_approval_setup_token(UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_approval_setup_token(UUID, INTEGER, TEXT, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.revoke_approval_setup_token(UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.has_approval_setup_token(UUID)
    TO service_role;
