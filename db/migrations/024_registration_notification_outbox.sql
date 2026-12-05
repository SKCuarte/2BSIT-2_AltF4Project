-- Deliver approval and rejection notifications from one durable outbox.
ALTER TABLE public.approval_notification_outbox
    ADD COLUMN recipient_email TEXT;

UPDATE public.approval_notification_outbox AS outbox
SET recipient_email = account.email
FROM public.app_user AS account
WHERE account.id = outbox.app_user_id
  AND outbox.recipient_email IS NULL;

ALTER TABLE public.approval_notification_outbox
    ALTER COLUMN recipient_email SET NOT NULL,
    ADD CONSTRAINT approval_notification_recipient_email_check
        CHECK (length(btrim(recipient_email)) > 0);

ALTER TABLE public.approval_notification_outbox
    DROP CONSTRAINT IF EXISTS approval_notification_outbox_event_type_check,
    ADD CONSTRAINT approval_notification_outbox_event_type_check
        CHECK (event_type IN ('registration_approved', 'registration_rejected'));

COMMENT ON COLUMN public.approval_notification_outbox.recipient_email IS
    'Recipient address copied from the registered account in the same transaction as its decision.';

CREATE OR REPLACE FUNCTION public.enforce_registration_email_verification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    verified_identity BOOLEAN := FALSE;
BEGIN
    IF TG_OP = 'UPDATE'
       AND (
           NEW.email IS DISTINCT FROM OLD.email
           OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
       )
    THEN
        NEW.email_verified_at := NULL;
    END IF;

    IF NEW.email_verified_at IS NOT NULL THEN
        SELECT EXISTS (
            SELECT 1
            FROM auth.users AS auth_user
            WHERE auth_user.id = NEW.auth_user_id
              AND auth_user.email_confirmed_at IS NOT NULL
              AND lower(auth_user.email) = lower(NEW.email)
        )
        INTO verified_identity;

        IF verified_identity IS NOT TRUE THEN
            RAISE EXCEPTION 'Registration email verification is invalid'
                USING ERRCODE = 'check_violation';
        END IF;
    END IF;

    IF NEW.approval_status = 'Approved'
       AND NEW.email_verified_at IS NULL
       AND NOT EXISTS (
           SELECT 1
           FROM public.approval_notification_outbox AS outbox
           JOIN public.approval_setup_token AS setup
             ON setup.event_id = outbox.event_id
            AND setup.app_user_id = outbox.app_user_id
           WHERE outbox.app_user_id = NEW.id
             AND outbox.event_type = 'registration_approved'
             AND lower(outbox.recipient_email) = lower(NEW.email)
             AND setup.used_at IS NULL
             AND setup.revoked_at IS NULL
       )
    THEN
        RAISE EXCEPTION 'An approval setup notification is required before approving an unverified registration'
            USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_registration_email_verification()
    FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.approve_user_registration_with_notification(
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
    approved_account RECORD;
    target_account RECORD;
    affected_rows INTEGER;
BEGIN
    IF p_event_id IS NULL
       OR p_token_hash_hex IS NULL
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

    EXECUTE format(
        'SELECT account.id::text AS id, account.email, account.first_name, account.is_blocked ' ||
        'FROM public.app_user AS account ' ||
        'WHERE account.id::text = $1 ' ||
        'AND account.approval_status = ''Pending'' ' ||
        'AND %s FOR UPDATE',
        role_predicate
    )
    INTO target_account
    USING p_app_user_id;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows = 0 THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.approval_notification_outbox
        (event_id, app_user_id, event_type, recipient_email)
    SELECT p_event_id, account.id, 'registration_approved', account.email
    FROM public.app_user AS account
    WHERE account.id::text = target_account.id;

    INSERT INTO public.approval_setup_token
        (event_id, app_user_id, token_hash, expires_at)
    SELECT p_event_id, account.id, decode(p_token_hash_hex, 'hex'),
           CURRENT_TIMESTAMP + INTERVAL '24 hours'
    FROM public.app_user AS account
    WHERE account.id::text = target_account.id;

    IF EXISTS (
        SELECT 1
        FROM pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.app_user'::regclass
          AND attribute.attname = 'status'
          AND NOT attribute.attisdropped
    ) THEN
        EXECUTE
            'UPDATE public.app_user ' ||
            'SET approval_status = ''Approved'', status = ''Active'' ' ||
            'WHERE id::text = $1 AND approval_status = ''Pending'' ' ||
            'RETURNING id::text, email, first_name, is_blocked'
        INTO approved_account
        USING target_account.id;
    ELSE
        EXECUTE
            'UPDATE public.app_user ' ||
            'SET approval_status = ''Approved'' ' ||
            'WHERE id::text = $1 AND approval_status = ''Pending'' ' ||
            'RETURNING id::text, email, first_name, is_blocked'
        INTO approved_account
        USING target_account.id;
    END IF;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows = 0 THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'event_id', p_event_id,
        'app_user_id', approved_account.id,
        'email', approved_account.email,
        'first_name', approved_account.first_name,
        'was_blocked', approved_account.is_blocked
    );
END;
$$;

CREATE FUNCTION public.reject_user_registration_with_notification(
    p_app_user_id TEXT,
    p_event_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    role_column TEXT;
    role_predicate TEXT;
    target_account RECORD;
    rejected_account RECORD;
    affected_rows INTEGER;
BEGIN
    IF p_event_id IS NULL THEN
        RAISE EXCEPTION 'Invalid rejection notification input'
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

    EXECUTE format(
        'SELECT account.id::text AS id, account.email ' ||
        'FROM public.app_user AS account ' ||
        'WHERE account.id::text = $1 ' ||
        'AND account.approval_status = ''Pending'' ' ||
        'AND %s FOR UPDATE',
        role_predicate
    )
    INTO target_account
    USING p_app_user_id;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows = 0 THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.approval_notification_outbox
        (event_id, app_user_id, event_type, recipient_email)
    SELECT p_event_id, account.id, 'registration_rejected', account.email
    FROM public.app_user AS account
    WHERE account.id::text = target_account.id;

    EXECUTE
        'UPDATE public.app_user ' ||
        'SET approval_status = ''Rejected'' ' ||
        'WHERE id::text = $1 AND approval_status = ''Pending'' ' ||
        'RETURNING id::text, is_blocked'
    INTO rejected_account
    USING target_account.id;

    GET DIAGNOSTICS affected_rows = ROW_COUNT;
    IF affected_rows = 0 THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'event_id', p_event_id,
        'app_user_id', rejected_account.id,
        'was_blocked', rejected_account.is_blocked
    );
END;
$$;

CREATE FUNCTION public.claim_registration_notification(p_event_id UUID)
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
              AND outbox.event_type = 'registration_approved'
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
        outbox.event_type,
        outbox.attempts,
        outbox.lease_id,
        outbox.recipient_email AS email,
        token.generation,
        token.expires_at,
        encode(token.token_hash, 'hex') AS token_hash_hex,
        token.used_at,
        token.revoked_at,
        account.approval_status,
        account.email_verified_at
    INTO job
    FROM public.approval_notification_outbox AS outbox
    JOIN public.app_user AS account
      ON account.id = outbox.app_user_id
    LEFT JOIN public.approval_setup_token AS token
      ON token.event_id = outbox.event_id
    WHERE outbox.event_id = claimed_event;

    IF NOT FOUND THEN
        UPDATE public.approval_notification_outbox
        SET status = 'closed',
            lease_id = NULL,
            lease_expires_at = NULL,
            updated_at = CURRENT_TIMESTAMP
        WHERE event_id = claimed_event;
        RETURN NULL;
    END IF;

    IF (job.event_type = 'registration_approved'
        AND (job.approval_status <> 'Approved'
             OR job.generation IS NULL
             OR job.used_at IS NOT NULL
             OR job.revoked_at IS NOT NULL))
       OR (job.event_type = 'registration_rejected'
           AND job.approval_status <> 'Rejected')
    THEN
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
        'event_type', job.event_type,
        'attempts', job.attempts,
        'lease_id', job.lease_id,
        'generation', job.generation,
        'expires_at', job.expires_at,
        'needs_rotation', COALESCE(
            job.expires_at <= CURRENT_TIMESTAMP + INTERVAL '5 minutes',
            FALSE
        ),
        'token_hash_hex', job.token_hash_hex,
        'email', job.email
    );
END;
$$;

CREATE FUNCTION public.list_retryable_registration_notifications(
    p_limit INTEGER DEFAULT 100
)
RETURNS TABLE (
    event_id UUID,
    app_user_id TEXT,
    event_type TEXT,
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
        outbox.event_type::text,
        account.first_name::text,
        outbox.recipient_email,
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
                AND outbox.event_type = 'registration_approved'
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
    JOIN public.app_user AS account
      ON account.id = outbox.app_user_id
    WHERE outbox.event_type IN ('registration_approved', 'registration_rejected')
      AND (
          outbox.status IN ('pending', 'retryable')
          OR (
              outbox.status = 'sending'
              AND outbox.lease_expires_at <= CURRENT_TIMESTAMP
          )
          OR (
              outbox.status = 'sent'
              AND outbox.event_type = 'registration_approved'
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
    ORDER BY 10 DESC, outbox.next_attempt_at, outbox.created_at
    LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 100), 100));
$$;

CREATE OR REPLACE FUNCTION public.redeem_approval_setup_token(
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
      AND setup.redemption_reservation_id IS NULL
      AND account.status = 'Active'
      AND account.approval_status = 'Approved'
      AND account.is_blocked = FALSE
    FOR UPDATE OF setup, account;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    IF public.reserve_password_setup(auth_identity, p_reservation_id) IS DISTINCT FROM TRUE THEN
        RETURN NULL;
    END IF;

    UPDATE public.approval_setup_token
    SET redemption_reservation_id = p_reservation_id,
        redemption_started_at = CURRENT_TIMESTAMP
    WHERE event_id = p_event_id
      AND generation = p_generation
      AND token_hash = decode(p_token_hash_hex, 'hex')
      AND expires_at > CURRENT_TIMESTAMP
      AND used_at IS NULL
      AND revoked_at IS NULL
      AND redemption_reservation_id IS NULL;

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

CREATE OR REPLACE FUNCTION public.complete_approval_setup_redemption(
    p_event_id UUID,
    p_reservation_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    auth_identity UUID;
    account_id TEXT;
    account_email TEXT;
    auth_email TEXT;
    confirmed_at TIMESTAMPTZ;
BEGIN
    SELECT account.auth_user_id,
           account.id::text,
           account.email,
           auth_user.email,
           auth_user.email_confirmed_at
    INTO auth_identity, account_id, account_email, auth_email, confirmed_at
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    JOIN auth.users AS auth_user
      ON auth_user.id = account.auth_user_id
    WHERE setup.event_id = p_event_id
      AND setup.redemption_reservation_id = p_reservation_id
      AND setup.used_at IS NULL
      AND setup.revoked_at IS NULL
      AND account.status = 'Active'
      AND account.approval_status = 'Approved'
      AND account.is_blocked = FALSE
    FOR UPDATE OF setup, account;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF confirmed_at IS NULL
       OR lower(auth_email) <> lower(account_email)
    THEN
        RETURN FALSE;
    END IF;

    UPDATE public.app_user
    SET email_verified_at = confirmed_at
    WHERE id::text = account_id
      AND approval_status = 'Approved'
      AND status = 'Active'
      AND is_blocked = FALSE;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    UPDATE public.approval_setup_token
    SET used_at = CURRENT_TIMESTAMP,
        redemption_reservation_id = NULL,
        redemption_started_at = NULL
    WHERE event_id = p_event_id
      AND redemption_reservation_id = p_reservation_id
      AND used_at IS NULL
      AND revoked_at IS NULL;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF public.release_password_setup(auth_identity, p_reservation_id) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Password setup reservation could not be released after Auth success';
    END IF;

    RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.reject_user_registration_with_notification(TEXT, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_registration_notification(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.list_retryable_registration_notifications(INTEGER)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.reject_user_registration_with_notification(TEXT, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_registration_notification(UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.list_retryable_registration_notifications(INTEGER)
    TO service_role;
