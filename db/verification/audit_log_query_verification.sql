BEGIN;

DO $fixture_guard$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE email IN (
            'audit143.superadmin@example.invalid',
            'audit143.viewer@example.invalid',
            'audit143.denied@example.invalid'
        )
    ) OR EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name IN ('AUDIT143_TEST', 'AUDIT143_OTHER')
           OR record_key LIKE 'AUDIT143_FIXTURE_%'
    ) THEN
        RAISE EXCEPTION
            'Audit query verification fixture identifiers already exist';
    END IF;
END;
$fixture_guard$;

DO $auth_fixtures$
DECLARE
    fixture_ids UUID[] := ARRAY[
        '00000000-0000-4000-8000-000000000191'::UUID,
        '00000000-0000-4000-8000-000000000192'::UUID,
        '00000000-0000-4000-8000-000000000193'::UUID
    ];
    fixture_emails TEXT[] := ARRAY[
        'audit143.superadmin@example.invalid',
        'audit143.viewer@example.invalid',
        'audit143.denied@example.invalid'
    ];
BEGIN
    IF NOT pg_catalog.has_table_privilege(
        CURRENT_USER, 'auth.users', 'INSERT'
    ) THEN
        PERFORM pg_catalog.set_config(
            'app.audit143_fixture_users', 'false', TRUE
        );
        RETURN;
    END IF;

    INSERT INTO auth.users (id, email)
    VALUES
        (fixture_ids[1], fixture_emails[1]),
        (fixture_ids[2], fixture_emails[2]),
        (fixture_ids[3], fixture_emails[3]);

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'auth'
          AND table_name = 'users'
          AND column_name = 'email_confirmed_at'
    ) THEN
        EXECUTE
            'UPDATE auth.users
             SET email_confirmed_at = CURRENT_TIMESTAMP
             WHERE id = ANY ($1)'
        USING fixture_ids;
    END IF;

    PERFORM pg_catalog.set_config(
        'app.audit143_fixture_users', 'true', TRUE
    );
END;
$auth_fixtures$;

DO $app_user_fixtures$
DECLARE
    has_approval_status BOOLEAN;
    has_email_verified_at BOOLEAN;
    has_auth_confirmation BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'app_user'
          AND column_name = 'approval_status'
    ) INTO has_approval_status;

    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'app_user'
          AND column_name = 'email_verified_at'
    ) INTO has_email_verified_at;

    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'auth'
          AND table_name = 'users'
          AND column_name = 'email_confirmed_at'
    ) INTO has_auth_confirmation;

    IF pg_catalog.current_setting(
        'app.audit143_fixture_users', TRUE
    ) IS DISTINCT FROM 'true' THEN
        RETURN;
    END IF;

    IF has_approval_status AND has_email_verified_at AND has_auth_confirmation THEN
        INSERT INTO public.app_user (
            first_name, last_name, email, role_id, auth_user_id,
            approval_status, status, is_blocked, email_verified_at
        )
        SELECT fixture.first_name,
               fixture.last_name,
               fixture.email,
               account_role.id,
               fixture.auth_user_id,
               'Approved',
               'Active',
               FALSE,
               auth_user.email_confirmed_at
        FROM (VALUES
            ('Audit', 'Superadmin', 'audit143.superadmin@example.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000191'::UUID),
            ('Audit', 'Viewer', 'audit143.viewer@example.invalid', 'User', '00000000-0000-4000-8000-000000000192'::UUID),
            ('Audit', 'Denied', 'audit143.denied@example.invalid', 'User', '00000000-0000-4000-8000-000000000193'::UUID)
        ) AS fixture(first_name, last_name, email, role_name, auth_user_id)
        JOIN public.role AS account_role
          ON account_role.name = fixture.role_name
        JOIN auth.users AS auth_user
          ON auth_user.id = fixture.auth_user_id
         AND auth_user.email = fixture.email;
    ELSIF has_approval_status THEN
        INSERT INTO public.app_user (
            first_name, last_name, email, role_id, auth_user_id,
            approval_status, status, is_blocked
        )
        SELECT fixture.first_name,
               fixture.last_name,
               fixture.email,
               account_role.id,
               fixture.auth_user_id,
               'Approved',
               'Active',
               FALSE
        FROM (VALUES
            ('Audit', 'Superadmin', 'audit143.superadmin@example.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000191'::UUID),
            ('Audit', 'Viewer', 'audit143.viewer@example.invalid', 'User', '00000000-0000-4000-8000-000000000192'::UUID),
            ('Audit', 'Denied', 'audit143.denied@example.invalid', 'User', '00000000-0000-4000-8000-000000000193'::UUID)
        ) AS fixture(first_name, last_name, email, role_name, auth_user_id)
        JOIN public.role AS account_role
          ON account_role.name = fixture.role_name;
    ELSE
        RAISE EXCEPTION
            'Audit verification requires app_user approval_status for authorized fixtures';
    END IF;
END;
$app_user_fixtures$;

DO $permission_fixture$
DECLARE
    actor_id BIGINT;
BEGIN
    IF pg_catalog.current_setting(
        'app.audit143_fixture_users', TRUE
    ) IS DISTINCT FROM 'true' THEN
        RETURN;
    END IF;

    SELECT id INTO actor_id
    FROM public.app_user
    WHERE email = 'audit143.superadmin@example.invalid';

    PERFORM pg_catalog.set_config('app.user_id', actor_id::TEXT, TRUE);

    INSERT INTO public.user_permission (user_id, right_id, granted_by)
    SELECT viewer.id, audit_right.id, actor.id
    FROM public.app_user AS actor
    JOIN public.app_user AS viewer
      ON viewer.email = 'audit143.viewer@example.invalid'
    JOIN public.rights AS audit_right
      ON audit_right.code = 'AUDIT_LOG_VIEW'
    WHERE actor.email = 'audit143.superadmin@example.invalid';
END;
$permission_fixture$;

DO $verification$
DECLARE
    superadmin_id BIGINT;
    viewer_id BIGINT;
    denied_id BIGINT;
    identifier_column TEXT;
    actor_column TEXT;
    timestamp_column TEXT;
    created_action TEXT;
    edited_action TEXT;
    deleted_action TEXT;
    restored_action TEXT;
    start_first BIGINT;
    start_second BIGINT;
    end_boundary BIGINT;
    after_boundary BIGINT;
    before_boundary BIGINT;
    other_entity BIGINT;
    result_count INTEGER;
    all_active_right_ids BIGINT[];
    first_order BIGINT[];
    second_order BIGINT[];
    denied BOOLEAN := FALSE;
    fixture_users_created BOOLEAN :=
        pg_catalog.current_setting('app.audit143_fixture_users', TRUE) = 'true';
BEGIN
    IF fixture_users_created THEN
        SELECT id INTO superadmin_id
        FROM public.app_user
        WHERE email = 'audit143.superadmin@example.invalid';
        SELECT id INTO viewer_id
        FROM public.app_user
        WHERE email = 'audit143.viewer@example.invalid';
        SELECT id INTO denied_id
        FROM public.app_user
        WHERE email = 'audit143.denied@example.invalid';
    ELSE
        SELECT effective_right.user_id INTO superadmin_id
        FROM public.v_user_effective_rights AS effective_right
        WHERE effective_right.right_code = 'AUDIT_LOG_VIEW'
          AND effective_right.granted
        ORDER BY effective_right.user_id
        LIMIT 1;
    END IF;

    IF superadmin_id IS NULL THEN
        RAISE EXCEPTION
            'Audit verification requires an active user with AUDIT_LOG_VIEW';
    END IF;

    IF fixture_users_created THEN
        SELECT pg_catalog.array_agg(permission_right.id ORDER BY permission_right.id)
        INTO all_active_right_ids
        FROM public.rights AS permission_right
        JOIN public.module AS module
          ON module.id = permission_right.module_id
        WHERE permission_right.status = 'Active'
          AND module.status = 'Active';

        PERFORM public.manage_user_permissions(
            superadmin_id, viewer_id, all_active_right_ids
        );

        SELECT COUNT(*) INTO result_count
        FROM public.user_permission
        WHERE user_id = viewer_id
          AND status = 'Active';

        IF result_count <> pg_catalog.cardinality(all_active_right_ids) THEN
            RAISE EXCEPTION
                'Permission RPC must accept the complete active rights catalogue';
        END IF;
    END IF;

    SELECT attribute.attname
    INTO identifier_column
    FROM pg_catalog.pg_constraint AS constraint_info
    JOIN pg_catalog.pg_attribute AS attribute
      ON attribute.attrelid = constraint_info.conrelid
     AND attribute.attnum = constraint_info.conkey[1]
    WHERE constraint_info.conrelid = pg_catalog.to_regclass('public.audit_log')
      AND constraint_info.contype = 'p'
      AND pg_catalog.cardinality(constraint_info.conkey) = 1
      AND attribute.attname IN ('id', 'audit_id')
      AND attribute.atttypid = 'pg_catalog.int8'::pg_catalog.regtype;

    IF identifier_column = 'id' THEN
        actor_column := 'app_user';
        timestamp_column := 'occurred_at';
        created_action := 'CREATED';
        edited_action := 'EDITED';
        deleted_action := 'DELETED';
        restored_action := 'RESTORED';
    ELSIF identifier_column = 'audit_id' THEN
        actor_column := 'action_by';
        timestamp_column := 'action_at';
        created_action := 'ADD';
        edited_action := 'EDIT';
        deleted_action := 'DELETE';
        restored_action := 'RESTORE';
    ELSE
        RAISE EXCEPTION
            'Audit verification requires a supported, single-column BIGINT audit primary key';
    END IF;

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO start_first
    USING 'AUDIT143_TEST', created_action, 'AUDIT143_FIXTURE_START_A',
          'audit143-actor-a',
          TIMESTAMPTZ '2099-12-31 00:00:00 Asia/Kuala_Lumpur';

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO start_second
    USING 'AUDIT143_TEST', created_action, 'AUDIT143_FIXTURE_START_B',
          'audit143-actor-a',
          TIMESTAMPTZ '2099-12-31 00:00:00 Asia/Kuala_Lumpur';

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO end_boundary
    USING 'AUDIT143_TEST', edited_action, 'AUDIT143_FIXTURE_END',
          'audit143-actor-a',
          TIMESTAMPTZ '2099-12-31 23:59:59.999999 Asia/Kuala_Lumpur';

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO after_boundary
    USING 'AUDIT143_TEST', restored_action, 'AUDIT143_FIXTURE_AFTER',
          'audit143-actor-a',
          TIMESTAMPTZ '2100-01-01 00:00:00 Asia/Kuala_Lumpur';

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO before_boundary
    USING 'AUDIT143_OTHER', deleted_action, 'AUDIT143_FIXTURE_BEFORE',
          'audit143-actor-b',
          TIMESTAMPTZ '2099-12-30 23:59:59.999999 Asia/Kuala_Lumpur';

    EXECUTE pg_catalog.format(
        'INSERT INTO public.audit_log
            (table_name, action, record_key, %1$I, %2$I)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING %3$I',
        actor_column, timestamp_column, identifier_column
    )
    INTO other_entity
    USING 'AUDIT143_OTHER', created_action, 'AUDIT143_FIXTURE_OTHER',
          'audit143-actor-b',
          TIMESTAMPTZ '2099-12-31 12:00:00 Asia/Kuala_Lumpur';

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id, DATE '2099-12-31', DATE '2099-12-31'
    ) AS result
    WHERE result.audit_identifier IN (
        start_first, start_second, end_boundary, other_entity
    );
    IF result_count <> 4 OR EXISTS (
        SELECT 1
        FROM public.audit_log_query(
            superadmin_id, DATE '2099-12-31', DATE '2099-12-31'
        ) AS result
        WHERE result.audit_identifier IN (before_boundary, after_boundary)
    ) THEN
        RAISE EXCEPTION
            'Inclusive date filter must include both local-day boundaries and exclude adjacent dates';
    END IF;

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id, NULL, NULL, 'AUDIT143_TEST'
    ) AS result;
    IF result_count <> 4 THEN
        RAISE EXCEPTION 'Entity filter did not isolate the disposable audit entity';
    END IF;

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id, NULL, NULL, NULL, created_action
    ) AS result
    WHERE result.action <> created_action;
    IF result_count <> 0 OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log_query(
            superadmin_id, NULL, NULL, NULL, created_action
        ) AS result
        WHERE result.audit_identifier = start_first
    ) OR EXISTS (
        SELECT 1
        FROM public.audit_log_query(
            superadmin_id, NULL, NULL, NULL, created_action
        ) AS result
        WHERE result.audit_identifier = end_boundary
    ) THEN
        RAISE EXCEPTION 'Action filter did not isolate the requested action';
    END IF;

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id, NULL, NULL, NULL, NULL, 'audit143-actor-a'
    ) AS result
    WHERE result.audit_identifier IN (
        start_first, start_second, end_boundary, after_boundary
    );
    IF result_count <> 4 OR EXISTS (
        SELECT 1
        FROM public.audit_log_query(
            superadmin_id, NULL, NULL, NULL, NULL, 'audit143-actor-a'
        ) AS result
        WHERE result.audit_identifier IN (before_boundary, other_entity)
    ) THEN
        RAISE EXCEPTION 'Actor filter did not isolate the requested actor';
    END IF;

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id,
        DATE '2099-12-31',
        DATE '2099-12-31',
        'AUDIT143_TEST',
        created_action,
        'audit143-actor-a'
    ) AS result
    WHERE result.audit_identifier IN (start_first, start_second);
    IF result_count <> 2 OR EXISTS (
        SELECT 1
        FROM public.audit_log_query(
            superadmin_id,
            DATE '2099-12-31',
            DATE '2099-12-31',
            'AUDIT143_TEST',
            created_action,
            'audit143-actor-a'
        ) AS result
        WHERE result.audit_identifier NOT IN (start_first, start_second)
    ) THEN
        RAISE EXCEPTION 'Combined filters did not return only matching audit rows';
    END IF;

    SELECT COUNT(*) INTO result_count
    FROM public.audit_log_query(
        superadmin_id,
        DATE '2099-12-31',
        DATE '2099-12-31',
        'AUDIT143_TEST',
        created_action,
        'audit143-no-such-actor'
    );
    IF result_count <> 0 THEN
        RAISE EXCEPTION 'An unmatched audit filter must return an empty result';
    END IF;

    SELECT pg_catalog.array_agg(result.audit_identifier)
    INTO first_order
    FROM public.audit_log_query(
        superadmin_id,
        DATE '2099-12-31',
        DATE '2100-01-01',
        'AUDIT143_TEST',
        NULL,
        'audit143-actor-a'
    ) AS result;
    SELECT pg_catalog.array_agg(result.audit_identifier)
    INTO second_order
    FROM public.audit_log_query(
        superadmin_id,
        DATE '2099-12-31',
        DATE '2100-01-01',
        'AUDIT143_TEST',
        NULL,
        'audit143-actor-a'
    ) AS result;
    IF first_order IS DISTINCT FROM second_order
       OR first_order IS DISTINCT FROM ARRAY[
           after_boundary, end_boundary, start_second, start_first
       ]::BIGINT[] THEN
        RAISE EXCEPTION
            'Audit results must be newest-first, with the verified primary key breaking timestamp ties';
    END IF;

    IF viewer_id IS NOT NULL THEN
        SELECT COUNT(*) INTO result_count
        FROM public.audit_log_query(
            viewer_id,
            DATE '2099-12-31',
            DATE '2099-12-31',
            'AUDIT143_TEST'
        );
        IF result_count <> 3 THEN
            RAISE EXCEPTION 'An explicitly granted AUDIT_LOG_VIEW user must be authorized';
        END IF;
    END IF;

    IF denied_id IS NOT NULL THEN
        BEGIN
            PERFORM 1
            FROM public.audit_log_query(
                denied_id,
                DATE '2099-12-31',
                DATE '2099-12-31',
                'AUDIT143_TEST'
            )
            LIMIT 1;
        EXCEPTION
            WHEN insufficient_privilege THEN
                denied := TRUE;
        END;
        IF NOT denied THEN
            RAISE EXCEPTION 'A user without AUDIT_LOG_VIEW must be denied';
        END IF;
    END IF;

    IF NOT pg_catalog.has_function_privilege(
        'service_role',
        'public.audit_log_query(bigint,date,date,text,text,text)',
        'EXECUTE'
    ) OR pg_catalog.has_function_privilege(
        'anon',
        'public.audit_log_query(bigint,date,date,text,text,text)',
        'EXECUTE'
    ) OR pg_catalog.has_function_privilege(
        'authenticated',
        'public.audit_log_query(bigint,date,date,text,text,text)',
        'EXECUTE'
    ) OR pg_catalog.has_table_privilege(
        'service_role', 'public.audit_log', 'SELECT'
    ) OR pg_catalog.has_table_privilege(
        'anon', 'public.audit_log', 'SELECT'
    ) OR pg_catalog.has_table_privilege(
        'authenticated', 'public.audit_log', 'SELECT'
    ) THEN
        RAISE EXCEPTION
            'Only service_role may execute the function; API roles must not read the table directly';
    END IF;
END;
$verification$;

ROLLBACK;
