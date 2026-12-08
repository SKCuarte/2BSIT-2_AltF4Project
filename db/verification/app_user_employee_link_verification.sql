-- Run after all migrations in a disposable local/test database with the
-- documented auth.users stub. The transaction rolls all fixtures back.
BEGIN;

DO $verification$
DECLARE
    user_role_id BIGINT;
    auth_fixture_count INTEGER;
    constraint_name TEXT;
    missing_employee_rejected BOOLEAN := FALSE;
    duplicate_link_rejected BOOLEAN := FALSE;
    linked_auth_user_id UUID := '00000000-0000-4000-8000-000000000001';
    null_auth_user_id UUID := '00000000-0000-4000-8000-000000000002';
    missing_auth_user_id UUID := '00000000-0000-4000-8000-000000000003';
    duplicate_auth_user_id UUID := '00000000-0000-4000-8000-000000000004';
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_attribute
        WHERE attrelid = 'public.app_user'::regclass
          AND attname = 'empno'
          AND attnum > 0
          AND NOT attisdropped
    ) THEN
        RAISE EXCEPTION 'app_user.employee_id is canonical; a duplicate empno column must not exist';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('V-901', 'V-999')
    ) OR EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id IN (
            linked_auth_user_id,
            null_auth_user_id,
            missing_auth_user_id,
            duplicate_auth_user_id
        )
           OR email IN (
               'verify.user@example.invalid',
               'verify.admin@example.invalid',
               'verify.superadmin@example.invalid',
               'verify.grantor@example.invalid'
           )
    ) THEN
        RAISE EXCEPTION 'Employee-link verification fixtures are already in use';
    END IF;

    SELECT id
    INTO user_role_id
    FROM public.role
    WHERE name = 'User'
      AND status = 'Active';

    IF user_role_id IS NULL THEN
        RAISE EXCEPTION 'An active User role is required for employee-link verification';
    END IF;

    SELECT COUNT(*)
    INTO auth_fixture_count
    FROM auth.users
    WHERE (id, email) IN (
            (linked_auth_user_id, 'verify.user@example.invalid'),
            (null_auth_user_id, 'verify.admin@example.invalid'),
            (missing_auth_user_id, 'verify.superadmin@example.invalid'),
            (duplicate_auth_user_id, 'verify.grantor@example.invalid')
        );

    IF auth_fixture_count <> 4 THEN
        RAISE EXCEPTION 'Employee-link verification requires the documented auth.users test identities';
    END IF;

    INSERT INTO public."EMPLOYEE" (
        employee_id,
        first_name,
        last_name,
        gender,
        hire_date,
        status,
        stamp
    )
    VALUES (
        'V-901',
        'Link',
        'Fixture',
        'F',
        DATE '2020-01-01',
        'Active',
        'CREATED verify 2026-01-01 9:00 AM'
    );

    INSERT INTO public.app_user (
        first_name,
        last_name,
        email,
        role_id,
        auth_user_id,
        employee_id
    )
    VALUES (
        'Linked',
        'Account',
        'verify.user@example.invalid',
        user_role_id,
        linked_auth_user_id,
        'V-901'
    );

    INSERT INTO public.app_user (
        first_name,
        last_name,
        email,
        role_id,
        auth_user_id,
        employee_id
    )
    VALUES (
        'Unlinked',
        'Account',
        'verify.admin@example.invalid',
        user_role_id,
        null_auth_user_id,
        NULL
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public.app_user AS account
        JOIN public."EMPLOYEE" AS employee
          ON employee.employee_id = account.employee_id
        WHERE account.email = 'verify.user@example.invalid'
          AND account.auth_user_id = linked_auth_user_id
          AND account.employee_id = 'V-901'
    ) THEN
        RAISE EXCEPTION 'A valid optional employee link must reference the intended employee separately from Auth';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE email = 'verify.admin@example.invalid'
          AND auth_user_id = null_auth_user_id
          AND employee_id IS NULL
    ) THEN
        RAISE EXCEPTION 'An app_user without an employee link must be accepted';
    END IF;

    BEGIN
        INSERT INTO public.app_user (
            first_name,
            last_name,
            email,
            role_id,
            auth_user_id,
            employee_id
        )
        VALUES (
            'Missing',
            'Employee',
            'verify.superadmin@example.invalid',
            user_role_id,
            missing_auth_user_id,
            'V-999'
        );
    EXCEPTION
        WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS constraint_name = CONSTRAINT_NAME;
            IF constraint_name <> 'app_user_employee_id_fkey' THEN
                RAISE;
            END IF;
            missing_employee_rejected := TRUE;
    END;

    IF NOT missing_employee_rejected THEN
        RAISE EXCEPTION 'A non-NULL employee_id without an EMPLOYEE row must be rejected';
    END IF;

    BEGIN
        INSERT INTO public.app_user (
            first_name,
            last_name,
            email,
            role_id,
            auth_user_id,
            employee_id
        )
        VALUES (
            'Duplicate',
            'Link',
            'verify.grantor@example.invalid',
            user_role_id,
            duplicate_auth_user_id,
            'V-901'
        );
    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS constraint_name = CONSTRAINT_NAME;
            IF constraint_name <> 'app_user_employee_id_key' THEN
                RAISE;
            END IF;
            duplicate_link_rejected := TRUE;
    END;

    IF NOT duplicate_link_rejected THEN
        RAISE EXCEPTION 'An EMPLOYEE must not be linked to a second app_user';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'V-901'
          AND status = 'Active'
          AND stamp = 'CREATED verify 2026-01-01 9:00 AM'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE email = 'verify.user@example.invalid'
          AND status = 'Active'
          AND stamp LIKE 'CREATED system %'
    ) THEN
        RAISE EXCEPTION 'Creating an employee link must not alter employee or app_user status/stamp behavior';
    END IF;
END;
$verification$;

ROLLBACK;
