-- Run only against the disposable local/test database with the auth.users stub.
-- All profiles, notifications, tokens, and Auth fixtures roll back.
BEGIN;

INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
    ('00000000-0000-4000-8000-000000000201', 'verify.approve-one@example.invalid', NULL),
    ('00000000-0000-4000-8000-000000000202', 'verify.approve-two@example.invalid', NULL),
    ('00000000-0000-4000-8000-000000000203', 'verify.reject-one@example.invalid', NULL),
    ('00000000-0000-4000-8000-000000000204', 'verify.reject-two@example.invalid', NULL)
ON CONFLICT (id) DO NOTHING;

CREATE TEMP TABLE registration_notification_test_users (
    case_name TEXT PRIMARY KEY,
    app_user_id BIGINT NOT NULL,
    auth_user_id UUID NOT NULL
) ON COMMIT DROP;

INSERT INTO public.app_user (
    first_name, last_name, email, auth_user_id, role_id, status,
    approval_status, is_blocked, email_verified_at
)
SELECT 'Verify',
       'Notification',
       auth_user.email,
       auth_user.id,
       account_role.id,
       'Active',
       'Pending',
       FALSE,
       NULL
FROM auth.users AS auth_user
CROSS JOIN public.role AS account_role
WHERE auth_user.id BETWEEN
    '00000000-0000-4000-8000-000000000201'::uuid AND
    '00000000-0000-4000-8000-000000000204'::uuid
  AND account_role.name = 'User'
  AND account_role.status = 'Active'
RETURNING id, auth_user_id;

INSERT INTO registration_notification_test_users (case_name, app_user_id, auth_user_id)
SELECT CASE auth_user_id
           WHEN '00000000-0000-4000-8000-000000000201'::uuid THEN 'approve-one'
           WHEN '00000000-0000-4000-8000-000000000202'::uuid THEN 'approve-two'
           WHEN '00000000-0000-4000-8000-000000000203'::uuid THEN 'reject-one'
           ELSE 'reject-two'
       END,
       account.id,
       account.auth_user_id
FROM public.app_user AS account
WHERE account.auth_user_id BETWEEN
    '00000000-0000-4000-8000-000000000201'::uuid AND
    '00000000-0000-4000-8000-000000000204'::uuid;

SELECT public.approve_user_registration_with_notification(
    app_user_id::text,
    '11111111-1111-4111-8111-111111111201',
    repeat('a', 64)
)
FROM registration_notification_test_users
WHERE case_name = 'approve-one';

SELECT public.approve_user_registration_with_notification(
    app_user_id::text,
    '11111111-1111-4111-8111-111111111202',
    repeat('b', 64)
)
FROM registration_notification_test_users
WHERE case_name = 'approve-two';

SELECT public.reject_user_registration_with_notification(
    app_user_id::text,
    '11111111-1111-4111-8111-111111111203'
)
FROM registration_notification_test_users
WHERE case_name = 'reject-one';

SELECT public.reject_user_registration_with_notification(
    app_user_id::text,
    '11111111-1111-4111-8111-111111111204'
)
FROM registration_notification_test_users
WHERE case_name = 'reject-two';

DO $$
DECLARE
    first_claim JSONB;
    retry_claim JSONB;
    target_user registration_notification_test_users%ROWTYPE;
    event_uuid UUID;
BEGIN
    IF (SELECT COUNT(*) FROM public.approval_notification_outbox
        WHERE app_user_id IN (
            SELECT app_user_id FROM registration_notification_test_users
        )) <> 4
       OR (SELECT COUNT(DISTINCT event_type)
           FROM public.approval_notification_outbox
           WHERE app_user_id IN (
               SELECT app_user_id FROM registration_notification_test_users
           )) <> 2
       OR (SELECT COUNT(*) FROM public.approval_setup_token
           WHERE app_user_id IN (
               SELECT app_user_id FROM registration_notification_test_users
           )) <> 2
    THEN
        RAISE EXCEPTION 'Each successful decision must atomically create one matching outbox event';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.approval_notification_outbox AS outbox
        JOIN public.app_user AS account ON account.id = outbox.app_user_id
        WHERE outbox.app_user_id IN (
            SELECT app_user_id FROM registration_notification_test_users
        )
          AND outbox.recipient_email <> account.email
    ) THEN
        RAISE EXCEPTION 'Outbox recipient must be copied from the registered account';
    END IF;

    SELECT * INTO target_user
    FROM registration_notification_test_users
    WHERE case_name = 'approve-one';
    IF (SELECT email_verified_at FROM public.app_user
        WHERE id = target_user.app_user_id) IS NOT NULL THEN
        RAISE EXCEPTION 'Approval must not pretend the unverified address was already verified';
    END IF;

    IF public.approve_user_registration_with_notification(
        target_user.app_user_id::text,
        '11111111-1111-4111-8111-111111111205',
        repeat('c', 64)
    ) IS NOT NULL
       OR (SELECT COUNT(*) FROM public.approval_notification_outbox
           WHERE app_user_id = target_user.app_user_id) <> 1
    THEN
        RAISE EXCEPTION 'Repeating approval must not create another event';
    END IF;

    SELECT * INTO target_user
    FROM registration_notification_test_users
    WHERE case_name = 'reject-one';
    IF public.reject_user_registration_with_notification(
        target_user.app_user_id::text,
        '11111111-1111-4111-8111-111111111206'
    ) IS NOT NULL
       OR (SELECT COUNT(*) FROM public.approval_notification_outbox
           WHERE app_user_id = target_user.app_user_id) <> 1
    THEN
        RAISE EXCEPTION 'Repeating rejection must not create another event';
    END IF;

    event_uuid := '11111111-1111-4111-8111-111111111203';
    first_claim := public.claim_registration_notification(event_uuid);
    IF first_claim IS NULL
       OR first_claim->>'event_type' <> 'registration_rejected'
       OR first_claim->>'email' <> 'verify.reject-one@example.invalid'
    THEN
        RAISE EXCEPTION 'Rejection notification must claim the registered recipient';
    END IF;

    IF public.fail_approval_notification(
        event_uuid,
        (first_claim->>'lease_id')::uuid,
        'verification_failure'
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Failed delivery must remain retryable';
    END IF;

    UPDATE public.approval_notification_outbox
    SET next_attempt_at = CURRENT_TIMESTAMP
    WHERE event_id = event_uuid;
    retry_claim := public.claim_registration_notification(event_uuid);
    IF retry_claim IS NULL
       OR retry_claim->>'event_type' <> first_claim->>'event_type'
       OR retry_claim->>'email' <> first_claim->>'email'
       OR (SELECT COUNT(*) FROM public.approval_notification_outbox
           WHERE event_id = event_uuid) <> 1
    THEN
        RAISE EXCEPTION 'Retry must claim the same event and registered recipient';
    END IF;

    IF public.complete_approval_notification(
        event_uuid,
        (retry_claim->>'lease_id')::uuid
    ) IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Provider acceptance must mark the notification delivered';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.list_retryable_registration_notifications(100)
        WHERE event_id = '11111111-1111-4111-8111-111111111201'
          AND event_type = 'registration_approved'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.list_retryable_registration_notifications(100)
        WHERE event_id = '11111111-1111-4111-8111-111111111204'
          AND event_type = 'registration_rejected'
    ) THEN
        RAISE EXCEPTION 'The worker list must include every due approval and rejection event';
    END IF;

    IF NOT has_function_privilege(
           'service_role',
           'public.reject_user_registration_with_notification(text,uuid)',
           'EXECUTE'
       )
       OR NOT has_function_privilege(
           'service_role',
           'public.claim_registration_notification(uuid)',
           'EXECUTE'
       )
       OR NOT has_function_privilege(
           'service_role',
           'public.list_retryable_registration_notifications(integer)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'anon',
           'public.reject_user_registration_with_notification(text,uuid)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated',
           'public.claim_registration_notification(uuid)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated',
           'public.list_retryable_registration_notifications(integer)',
           'EXECUTE'
       )
    THEN
        RAISE EXCEPTION 'Notification mutation and dispatch RPCs must remain service-role-only';
    END IF;
END;
$$;

ROLLBACK;
