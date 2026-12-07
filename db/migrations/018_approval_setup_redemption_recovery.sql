ALTER TABLE public.approval_setup_token
    ADD COLUMN redemption_reservation_id UUID,
    ADD COLUMN redemption_started_at TIMESTAMPTZ,
    ADD CONSTRAINT approval_setup_redemption_state_check
        CHECK (
            (redemption_reservation_id IS NULL) =
            (redemption_started_at IS NULL)
        ),
    ADD CONSTRAINT approval_setup_used_token_not_claimed_check
        CHECK (used_at IS NULL OR redemption_reservation_id IS NULL);

COMMENT ON COLUMN public.approval_setup_token.redemption_reservation_id IS
    'Reservation holding an in-flight Auth password update; used_at is set only after confirmed Auth success or operator recovery.';
COMMENT ON COLUMN public.approval_setup_token.redemption_started_at IS
    'Start time of an in-flight Auth password update. It never expires automatically.';

CREATE OR REPLACE FUNCTION public.get_approval_setup_token(p_event_id UUID)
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
        setup.redemption_reservation_id,
        setup.redemption_started_at,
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
      AND account.email_verified_at IS NOT NULL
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

CREATE OR REPLACE FUNCTION public.rotate_expired_approval_setup_token(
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
      AND token.redemption_reservation_id IS NULL
    RETURNING token.expires_at INTO rotated_expiry;

    RETURN rotated_expiry;
END;
$$;

CREATE FUNCTION public.complete_approval_setup_redemption(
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
BEGIN
    SELECT account.auth_user_id
    INTO auth_identity
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    WHERE setup.event_id = p_event_id
      AND setup.redemption_reservation_id = p_reservation_id
      AND setup.used_at IS NULL
      AND setup.revoked_at IS NULL
    FOR UPDATE OF setup, account;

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

CREATE FUNCTION public.cancel_approval_setup_redemption(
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
BEGIN
    SELECT account.auth_user_id
    INTO auth_identity
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    WHERE setup.event_id = p_event_id
      AND setup.redemption_reservation_id = p_reservation_id
      AND setup.used_at IS NULL
      AND setup.revoked_at IS NULL
    FOR UPDATE OF setup, account;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    UPDATE public.approval_setup_token
    SET redemption_reservation_id = NULL,
        redemption_started_at = NULL
    WHERE event_id = p_event_id
      AND redemption_reservation_id = p_reservation_id
      AND used_at IS NULL
      AND revoked_at IS NULL;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF public.release_password_setup(auth_identity, p_reservation_id) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Password setup reservation could not be released';
    END IF;

    RETURN TRUE;
END;
$$;

CREATE FUNCTION public.recover_approval_setup_redemption(
    p_event_id UUID,
    p_reservation_id UUID,
    p_auth_update_succeeded BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
    auth_identity UUID;
    token_used_at TIMESTAMPTZ;
    token_revoked_at TIMESTAMPTZ;
    active_reservation UUID;
BEGIN
    IF p_auth_update_succeeded IS NULL OR p_reservation_id IS NULL THEN
        RETURN FALSE;
    END IF;

    SELECT
        account.auth_user_id,
        setup.used_at,
        setup.revoked_at,
        setup.redemption_reservation_id
    INTO
        auth_identity,
        token_used_at,
        token_revoked_at,
        active_reservation
    FROM public.approval_setup_token AS setup
    JOIN public.app_user AS account
      ON account.id = setup.app_user_id
    WHERE setup.event_id = p_event_id
    FOR UPDATE OF setup, account;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF p_auth_update_succeeded
       AND token_used_at IS NOT NULL
       AND active_reservation IS NULL
    THEN
        RETURN TRUE;
    END IF;

    IF token_used_at IS NOT NULL
       OR token_revoked_at IS NOT NULL
       OR active_reservation IS DISTINCT FROM p_reservation_id
    THEN
        RETURN FALSE;
    END IF;

    IF p_auth_update_succeeded THEN
        UPDATE public.approval_setup_token
        SET used_at = CURRENT_TIMESTAMP,
            redemption_reservation_id = NULL,
            redemption_started_at = NULL
        WHERE event_id = p_event_id
          AND redemption_reservation_id = p_reservation_id
          AND used_at IS NULL
          AND revoked_at IS NULL;
    ELSE
        UPDATE public.approval_setup_token
        SET redemption_reservation_id = NULL,
            redemption_started_at = NULL
        WHERE event_id = p_event_id
          AND redemption_reservation_id = p_reservation_id
          AND used_at IS NULL
          AND revoked_at IS NULL;
    END IF;

    IF NOT FOUND THEN
        RETURN FALSE;
    END IF;

    IF public.release_password_setup(auth_identity, p_reservation_id) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Password setup reservation could not be released during recovery';
    END IF;

    RETURN TRUE;
END;
$$;

COMMENT ON FUNCTION public.recover_approval_setup_redemption(UUID, UUID, BOOLEAN) IS
    'Owner-only recovery. Invoke only after an Auth operator confirms whether the password update succeeded and no request remains in flight.';

CREATE OR REPLACE FUNCTION public.revoke_approval_setup_token(p_event_id UUID)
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
      AND revoked_at IS NULL
      AND redemption_reservation_id IS NULL;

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

REVOKE ALL ON FUNCTION public.get_approval_setup_token(UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_approval_setup_token(UUID, INTEGER, TEXT, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rotate_expired_approval_setup_token(UUID, UUID, INTEGER, TEXT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_approval_setup_redemption(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cancel_approval_setup_redemption(UUID, UUID)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recover_approval_setup_redemption(UUID, UUID, BOOLEAN)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.revoke_approval_setup_token(UUID)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_approval_setup_token(UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_approval_setup_token(UUID, INTEGER, TEXT, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.rotate_expired_approval_setup_token(UUID, UUID, INTEGER, TEXT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_approval_setup_redemption(UUID, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.cancel_approval_setup_redemption(UUID, UUID)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.revoke_approval_setup_token(UUID)
    TO service_role;
