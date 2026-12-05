-- Run only against the disposable local/test database with the auth.users stub.
-- All profiles, notifications, tokens, and Auth fixtures roll back.
BEGIN;

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
    ('00000000-0000-4000-8000-000000000105', 'verify.approval@example.invalid', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000106', 'verify.approval-unverified@example.invalid', NULL)
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE approval_notification_test_users (
    case_name TEXT PRIMARY KEY,
    app_user_id BIGINT NOT NULL,
    auth_user_id UUID NOT NULL
) ON COMMIT DROP;

INSERT INTO public.app_user (
    first_name, last_name, email, auth_user_id, role_id, status,
    approval_status, is_blocked, email_verified_at
)
SELECT 'Verify',
       CASE WHEN auth_user.email_confirmed_at IS NULL THEN 'Unverified' ELSE 'Approval' END,
       auth_user.email,
       auth_user.id,
       account_role.id,
       'Active',
       'Pending',
       FALSE,
       CASE WHEN auth_user.email_confirmed_at IS NULL THEN NULL ELSE CURRENT_TIMESTAMP END
FROM auth.users AS auth_user
CROSS JOIN public.role AS account_role
WHERE auth_user.id IN (
    '00000000-0000-4000-8000-000000000105',
    '00000000-0000-4000-8000-000000000106'
)
  AND account_role.name = 'User'
RETURNING id, auth_user_id;

INSERT INTO approval_notification_test_users (case_name, app_user_id, auth_user_id)
SELECT CASE WHEN account.email_verified_at IS NULL THEN 'unverified' ELSE 'verified' END,
       account.id,
       account.auth_user_id
FROM public.app_user AS account
WHERE account.auth_user_id IN (
    '00000000-0000-4000-8000-000000000105',
    '00000000-0000-4000-8000-000000000106'
);

CREATE TEMP TABLE approval_notification_test_result (
    case_name TEXT PRIMARY KEY,
    rpc_result JSONB
) ON COMMIT DROP;

INSERT INTO approval_notification_test_result (case_name, rpc_result)
SELECT 'verified',
       public.approve_user_registration_with_notification(
           test_user.app_user_id::text,
           '11111111-1111-4111-8111-111111111101',
           repeat('a', 64)
       )
FROM approval_notification_test_users AS test_user
WHERE test_user.case_name = 'verified';

INSERT INTO approval_notification_test_result (case_name, rpc_result)
SELECT 'unverified',
       public.approve_user_registration_with_notification(
           test_user.app_user_id::text,
           '11111111-1111-4111-8111-111111111102',
           repeat('b', 64)
       )
FROM approval_notification_test_users AS test_user
WHERE test_user.case_name = 'unverified';

SELECT case_name,
       rpc_result IS NOT NULL AS approved,
       rpc_result IS NOT NULL AS passed
FROM approval_notification_test_result
ORDER BY case_name;

DO $$
DECLARE
    verified_user approval_notification_test_users%ROWTYPE;
    unverified_user approval_notification_test_users%ROWTYPE;
    first_claim JSONB;
    second_claim JSONB;
    duplicate_result JSONB;
    recovery_result BOOLEAN;
    recovered_reservation_id UUID;
    recovered_used_at TIMESTAMPTZ;
    recovered_revoked_at TIMESTAMPTZ;
    recovered_reservation_count BIGINT;
    success_claim JSONB;
    success_completion_result BOOLEAN;
    success_token_reservation_id UUID;
    success_used_at TIMESTAMPTZ;
    success_revoked_at TIMESTAMPTZ;
    success_account_email TEXT;
    success_auth_email TEXT;
    success_auth_email_confirmed_at TIMESTAMPTZ;
    success_reservation_count BIGINT;
    api_role TEXT;
    function_name TEXT;
    protected_table TEXT;
    privilege_name TEXT;
BEGIN
    SELECT * INTO verified_user
    FROM approval_notification_test_users
    WHERE case_name = 'verified';
    SELECT * INTO unverified_user
    FROM approval_notification_test_users
    WHERE case_name = 'unverified';

    IF (SELECT COUNT(*) FROM public.approval_notification_outbox
        WHERE app_user_id = verified_user.app_user_id) <> 1
       OR (SELECT COUNT(*) FROM public.approval_setup_token
           WHERE app_user_id = verified_user.app_user_id) <> 1
       OR (SELECT COUNT(*) FROM public.approval_notification_outbox
           WHERE app_user_id = unverified_user.app_user_id) <> 1
       OR (SELECT COUNT(*) FROM public.approval_setup_token
           WHERE app_user_id = unverified_user.app_user_id) <> 1 THEN
        RAISE EXCEPTION 'A successful approval must atomically create exactly one job and token digest';
    END IF;

    IF (SELECT approval_status FROM public.app_user
        WHERE id = verified_user.app_user_id) <> 'Approved'
       OR (SELECT email_verified_at FROM public.app_user
           WHERE id = verified_user.app_user_id) IS NULL
       OR (SELECT approval_status FROM public.app_user
           WHERE id = unverified_user.app_user_id) <> 'Approved'
       OR (SELECT email_verified_at FROM public.app_user
           WHERE id = unverified_user.app_user_id) IS NOT NULL THEN
        RAISE EXCEPTION 'Approval must preserve verification state until the setup link is redeemed';
    END IF;

    duplicate_result := public.approve_user_registration_with_notification(
        verified_user.app_user_id::text,
        '11111111-1111-4111-8111-111111111103',
        repeat('c', 64)
    );
    IF duplicate_result IS NOT NULL
       OR (SELECT COUNT(*) FROM public.approval_notification_outbox
           WHERE app_user_id = verified_user.app_user_id) <> 1 THEN
        RAISE EXCEPTION 'Duplicate approval must not create another notification job';
    END IF;

    first_claim := public.claim_approval_notification(
        '11111111-1111-4111-8111-111111111101'
    );
    IF first_claim IS NULL THEN
        RAISE EXCEPTION 'New approval notification must be claimable';
    END IF;
    IF public.fail_approval_notification(
        '11111111-1111-4111-8111-111111111101',
        (first_claim->>'lease_id')::uuid,
        'verification_failure'
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Failed delivery must remain retryable';
    END IF;

    UPDATE public.approval_notification_outbox
    SET next_attempt_at = CURRENT_TIMESTAMP
    WHERE event_id = '11111111-1111-4111-8111-111111111101';
    second_claim := public.claim_approval_notification(
        '11111111-1111-4111-8111-111111111101'
    );
    IF second_claim IS NULL
       OR second_claim->>'generation' <> first_claim->>'generation'
       OR second_claim->>'token_hash_hex' <> first_claim->>'token_hash_hex'
       OR (SELECT COUNT(*) FROM public.approval_setup_token
           WHERE app_user_id = verified_user.app_user_id) <> 1 THEN
        RAISE EXCEPTION 'Retry must reuse the existing setup token and notification event';
    END IF;
    IF public.complete_approval_notification(
        '11111111-1111-4111-8111-111111111101',
        (second_claim->>'lease_id')::uuid
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Successful relay acceptance must complete the notification';
    END IF;

    IF (SELECT octet_length(token_hash) FROM public.approval_setup_token
        WHERE event_id = '11111111-1111-4111-8111-111111111101') <> 32 THEN
        RAISE EXCEPTION 'Only a 32-byte token digest may be persisted';
    END IF;

    UPDATE public.approval_setup_token
    SET created_at = CURRENT_TIMESTAMP - INTERVAL '2 seconds',
        expires_at = CURRENT_TIMESTAMP - INTERVAL '1 second'
    WHERE event_id = '11111111-1111-4111-8111-111111111101';
    IF NOT EXISTS (
        SELECT 1
        FROM public.list_retryable_approval_notifications()
        WHERE event_id = '11111111-1111-4111-8111-111111111101'
          AND status = 'sent'
    ) THEN
        RAISE EXCEPTION 'An expired, unused setup link must be available for Superadmin resend';
    END IF;
    IF public.redeem_approval_setup_token(
        '11111111-1111-4111-8111-111111111101',
        0,
        repeat('a', 64),
        '22222222-2222-4222-8222-222222222201'
    ) IS NOT NULL THEN
        RAISE EXCEPTION 'Expired setup token must not be redeemed';
    END IF;

    UPDATE public.approval_setup_token
    SET expires_at = CURRENT_TIMESTAMP + INTERVAL '1 hour'
    WHERE event_id = '11111111-1111-4111-8111-111111111101';

    IF public.redeem_approval_setup_token(
        '11111111-1111-4111-8111-111111111101',
        0,
        repeat('a', 64),
        '22222222-2222-4222-8222-222222222201'
    ) IS NULL THEN
        RAISE EXCEPTION 'Valid setup token must be claimed for Auth update';
    END IF;
    IF (SELECT used_at FROM public.approval_setup_token
        WHERE event_id = '11111111-1111-4111-8111-111111111101') IS NOT NULL
       OR (SELECT redemption_reservation_id
           FROM public.approval_setup_token
           WHERE event_id = '11111111-1111-4111-8111-111111111101')
          <> '22222222-2222-4222-8222-222222222201'
       OR (SELECT COUNT(*) FROM public.password_setup_reservation
           WHERE auth_user_id = verified_user.auth_user_id) <> 1 THEN
        RAISE EXCEPTION 'Claiming must reserve setup without consuming the token';
    END IF;
    IF public.redeem_approval_setup_token(
        '11111111-1111-4111-8111-111111111101',
        0,
        repeat('a', 64),
        '22222222-2222-4222-8222-222222222202'
    ) IS NOT NULL THEN
        RAISE EXCEPTION 'A claimed token must reject a concurrent redemption';
    END IF;
    IF public.cancel_approval_setup_redemption(
        '11111111-1111-4111-8111-111111111101',
        '22222222-2222-4222-8222-222222222201'
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'A redemption cancelled before Auth starts must release its reservation';
    END IF;

    IF public.redeem_approval_setup_token(
        '11111111-1111-4111-8111-111111111101',
        0,
        repeat('a', 64),
        '22222222-2222-4222-8222-222222222203'
    ) IS NULL THEN
        RAISE EXCEPTION 'A safely released, unused setup token must remain redeemable';
    END IF;
    IF (SELECT redemption_reservation_id
        FROM public.approval_setup_token
        WHERE event_id = '11111111-1111-4111-8111-111111111101')
           IS DISTINCT FROM '22222222-2222-4222-8222-222222222203'
       OR (SELECT COUNT(*) FROM public.password_setup_reservation
           WHERE auth_user_id = verified_user.auth_user_id
             AND reservation_id = '22222222-2222-4222-8222-222222222203') <> 1 THEN
        RAISE EXCEPTION 'Auth failure recovery test did not establish the expected reservation';
    END IF;

    recovery_result := public.recover_approval_setup_redemption(
        '11111111-1111-4111-8111-111111111101',
        '22222222-2222-4222-8222-222222222203',
        FALSE
    );
    IF recovery_result IS DISTINCT FROM TRUE THEN
        SELECT redemption_reservation_id, used_at, revoked_at
        INTO recovered_reservation_id, recovered_used_at, recovered_revoked_at
        FROM public.approval_setup_token
        WHERE event_id = '11111111-1111-4111-8111-111111111101';
        SELECT COUNT(*)
        INTO recovered_reservation_count
        FROM public.password_setup_reservation
        WHERE auth_user_id = verified_user.auth_user_id;
        RAISE EXCEPTION 'Confirmed Auth failure recovery returned % (reservation %, used_at %, revoked_at %, remaining reservations %)',
            recovery_result, recovered_reservation_id, recovered_used_at,
            recovered_revoked_at, recovered_reservation_count;
    END IF;

    SELECT used_at
    INTO recovered_used_at
    FROM public.approval_setup_token
    WHERE event_id = '11111111-1111-4111-8111-111111111101';
    IF recovered_used_at IS NOT NULL THEN
        RAISE EXCEPTION 'Confirmed Auth failure recovery consumed the setup token at %',
            recovered_used_at;
    END IF;

    SELECT COUNT(*)
    INTO recovered_reservation_count
    FROM public.password_setup_reservation
    WHERE auth_user_id = verified_user.auth_user_id;
    IF recovered_reservation_count <> 0 THEN
        RAISE EXCEPTION 'Confirmed Auth failure recovery left % password setup reservation(s)',
            recovered_reservation_count;
    END IF;

    success_claim := public.redeem_approval_setup_token(
        '11111111-1111-4111-8111-111111111101',
        0,
        repeat('a', 64),
        '22222222-2222-4222-8222-222222222204'
    );
    IF success_claim IS NULL THEN
        RAISE EXCEPTION 'Successful Auth setup test could not claim the valid token';
    END IF;
    IF (success_claim->>'reservation_id')::UUID
       IS DISTINCT FROM '22222222-2222-4222-8222-222222222204' THEN
        RAISE EXCEPTION 'Successful Auth setup claimed unexpected reservation %',
            success_claim->>'reservation_id';
    END IF;

    success_completion_result := public.complete_approval_setup_redemption(
        '11111111-1111-4111-8111-111111111101',
        '22222222-2222-4222-8222-222222222204'
    );
    IF success_completion_result IS DISTINCT FROM TRUE THEN
        SELECT setup.redemption_reservation_id,
               setup.used_at,
               setup.revoked_at,
               account.email,
               auth_user.email,
               auth_user.email_confirmed_at
        INTO success_token_reservation_id,
             success_used_at,
             success_revoked_at,
             success_account_email,
             success_auth_email,
             success_auth_email_confirmed_at
        FROM public.approval_setup_token AS setup
        JOIN public.app_user AS account
          ON account.id = setup.app_user_id
        JOIN auth.users AS auth_user
          ON auth_user.id = account.auth_user_id
        WHERE setup.event_id = '11111111-1111-4111-8111-111111111101';
        SELECT COUNT(*)
        INTO success_reservation_count
        FROM public.password_setup_reservation
        WHERE auth_user_id = verified_user.auth_user_id;
        RAISE EXCEPTION 'Successful Auth completion returned % (token reservation %, used_at %, revoked_at %, account email %, Auth email %, Auth confirmed at %, remaining reservations %)',
            success_completion_result, success_token_reservation_id,
            success_used_at, success_revoked_at, success_account_email,
            success_auth_email, success_auth_email_confirmed_at,
            success_reservation_count;
    END IF;

    SELECT used_at
    INTO success_used_at
    FROM public.approval_setup_token
    WHERE event_id = '11111111-1111-4111-8111-111111111101';
    IF success_used_at IS NULL THEN
        RAISE EXCEPTION 'Successful Auth completion did not consume the setup token';
    END IF;

    SELECT COUNT(*)
    INTO success_reservation_count
    FROM public.password_setup_reservation
    WHERE auth_user_id = verified_user.auth_user_id;
    IF success_reservation_count <> 0 THEN
        RAISE EXCEPTION 'Successful Auth completion left % password setup reservation(s)',
            success_reservation_count;
    END IF;

    IF public.recover_approval_setup_redemption(
        '11111111-1111-4111-8111-111111111101',
        '22222222-2222-4222-8222-222222222204',
        TRUE
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Recovery after confirmed Auth success must be idempotent';
    END IF;

    IF NOT (SELECT relrowsecurity
            FROM pg_class
            WHERE oid = 'public.approval_notification_outbox'::regclass)
       OR NOT (SELECT relrowsecurity
               FROM pg_class
               WHERE oid = 'public.approval_setup_token'::regclass) THEN
        RAISE EXCEPTION 'Approval notification tables require RLS';
    END IF;

    FOREACH protected_table IN ARRAY ARRAY[
        'public.approval_notification_outbox',
        'public.approval_setup_token'
    ] LOOP
        FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
            FOREACH privilege_name IN ARRAY ARRAY[
                'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
            ] LOOP
                IF has_table_privilege(api_role, protected_table, privilege_name) THEN
                    RAISE EXCEPTION 'API role % has direct % on %', api_role, privilege_name, protected_table;
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;

    FOREACH function_name IN ARRAY ARRAY[
        'public.approve_user_registration_with_notification(text,uuid,text)',
        'public.claim_approval_notification(uuid)',
        'public.rotate_expired_approval_setup_token(uuid,uuid,integer,text)',
        'public.complete_approval_notification(uuid,uuid)',
        'public.fail_approval_notification(uuid,uuid,text)',
        'public.list_retryable_approval_notifications()',
        'public.get_approval_setup_token(uuid)',
        'public.redeem_approval_setup_token(uuid,integer,text,uuid)',
        'public.complete_approval_setup_redemption(uuid,uuid)',
        'public.cancel_approval_setup_redemption(uuid,uuid)',
        'public.revoke_approval_setup_token(uuid)',
        'public.has_approval_setup_token(uuid)'
    ] LOOP
        IF NOT has_function_privilege('service_role', function_name, 'EXECUTE') THEN
            RAISE EXCEPTION 'service_role must execute %', function_name;
        END IF;
        IF has_function_privilege('anon', function_name, 'EXECUTE')
           OR has_function_privilege('authenticated', function_name, 'EXECUTE') THEN
            RAISE EXCEPTION 'Public API role can execute %', function_name;
        END IF;
    END LOOP;

    IF has_function_privilege(
           'service_role',
           'public.recover_approval_setup_redemption(uuid,uuid,boolean)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'anon',
           'public.recover_approval_setup_redemption(uuid,uuid,boolean)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated',
           'public.recover_approval_setup_redemption(uuid,uuid,boolean)',
           'EXECUTE'
       ) THEN
        RAISE EXCEPTION 'Auth outcome recovery must remain restricted to the database owner/operator';
    END IF;
END;
$$;

ROLLBACK;
