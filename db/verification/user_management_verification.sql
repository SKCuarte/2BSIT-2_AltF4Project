-- Run after all migrations in a clean local/test database with auth.users fixtures
-- provisioned separately. CI uses a minimal auth.users stub; never insert test IDs
-- directly into a shared or production Supabase Auth schema.
-- Supports BIGINT or UUID app_user IDs with the required role_id-based schema.
-- This does not establish compatibility with any particular live schema.
-- Expected catalogue: 3 roles, 7 modules, 37 rights, and the module counts below.
-- The transaction rolls back its temporary user and permission fixtures.
-- Identity-sequence increments are not rolled back; never use a shared database.
BEGIN;

DO $$
DECLARE
    app_id_type REGTYPE;
    role_id_type REGTYPE;
    module_id_type REGTYPE;
BEGIN
    SELECT atttypid INTO app_id_type FROM pg_attribute
    WHERE attrelid = to_regclass('public.app_user') AND attname = 'id'
      AND attnum > 0 AND NOT attisdropped;
    SELECT atttypid INTO role_id_type FROM pg_attribute
    WHERE attrelid = to_regclass('public.role') AND attname = 'id'
      AND attnum > 0 AND NOT attisdropped;
    SELECT atttypid INTO module_id_type FROM pg_attribute
    WHERE attrelid = to_regclass('public.module') AND attname = 'id'
      AND attnum > 0 AND NOT attisdropped;
    IF app_id_type IS NULL OR app_id_type NOT IN ('bigint'::regtype, 'uuid'::regtype) THEN
        RAISE EXCEPTION 'Verification requires BIGINT or UUID app_user IDs';
    END IF;
    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('public.app_user', 'id', app_id_type),
            ('public.app_user', 'role_id', role_id_type),
            ('public.app_user', 'auth_user_id', 'uuid'::regtype),
            ('public.role', 'id', role_id_type),
            ('public.module', 'id', module_id_type),
            ('public.rights', 'id', 'bigint'::regtype),
            ('public.rights', 'module_id', module_id_type),
            ('public.user_permission', 'user_id', app_id_type),
            ('public.user_permission', 'right_id', 'bigint'::regtype),
            ('public.user_permission', 'granted_by', app_id_type)
        ) AS expected(table_name, column_name, column_type)
        LEFT JOIN pg_attribute actual
            ON actual.attrelid = to_regclass(expected.table_name)
           AND actual.attname = expected.column_name
           AND actual.attnum > 0 AND NOT actual.attisdropped
        WHERE expected.column_type IS NULL OR actual.atttypid IS DISTINCT FROM expected.column_type
    ) THEN
        RAISE EXCEPTION 'Verification requires matching user, role and module IDs and BIGINT right IDs';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.app_user account
        JOIN public.role account_role ON account_role.id = account.role_id
        WHERE account_role.name = 'Superadmin' AND account_role.status = 'Active'
          AND account.status = 'Active' AND account.approval_status = 'Approved'
          AND NOT account.is_blocked
    ) THEN
        RAISE EXCEPTION 'Verification requires a clean disposable database without existing eligible Superadmins';
    END IF;
END;
$$;

SELECT 'role' AS catalogue, 3 AS expected_count, COUNT(*) AS actual_count,
       COUNT(*) = 3 AS passed
FROM public.role
UNION ALL
SELECT 'module', 7, COUNT(*), COUNT(*) = 7 FROM public.module
UNION ALL
SELECT 'rights', 37, COUNT(*), COUNT(*) = 37 FROM public.rights;

SELECT expected.module_name, actual.rights_count AS actual_count, expected.expected_count,
       actual.rights_count IS NOT DISTINCT FROM expected.expected_count AS passed
FROM (VALUES
    ('Customer', 3),
    ('Product', 6),
    ('Human Resources', 10),
    ('Departments', 3),
    ('Sales', 7),
    ('Reports', 7),
    ('Audit Log', 1)
) AS expected(module_name, expected_count)
LEFT JOIN public.v_rights_count_by_module actual USING (module_name)
ORDER BY expected.module_name;

DO $$
DECLARE
    user_role_id public.role.id%TYPE;
    admin_role_id public.role.id%TYPE;
    superadmin_role_id public.role.id%TYPE;
    test_right_id public.rights.id%TYPE;
    second_right_id public.rights.id%TYPE;
    test_module_id public.module.id%TYPE;
    test_user_id public.app_user.id%TYPE;
    test_admin_id public.app_user.id%TYPE;
    test_grantor_id public.app_user.id%TYPE;
    test_superadmin_id public.app_user.id%TYPE;
    stored_email TEXT;
    stored_role TEXT;
    stored_approval_status TEXT;
    permission_status TEXT;
    permission_stamp TEXT;
    inactive_stamp TEXT;
    original_grantor public.user_permission.granted_by%TYPE;
    original_granted_at TIMESTAMPTZ;
    denied BOOLEAN;
    effective_count INTEGER;
    public_role TEXT;
    protected_table TEXT;
    privilege_name TEXT;
    app_id_type TEXT;
    id_column TEXT;
    user_id_value TEXT;
    admin_id_value TEXT;
    grantor_id_value TEXT;
    superadmin_id_value TEXT;
    id_sequence TEXT;
    managed_rpc TEXT;
    role_rpc TEXT;
    old_rpc TEXT;
    original_rpc TEXT;
BEGIN
    SELECT format_type(atttypid, atttypmod) INTO app_id_type FROM pg_attribute
    WHERE attrelid = 'public.app_user'::regclass AND attname = 'id'
      AND attnum > 0 AND NOT attisdropped;
    id_column := CASE WHEN app_id_type = 'uuid' THEN 'id, ' ELSE '' END;
    user_id_value := CASE WHEN app_id_type = 'uuid' THEN quote_literal('10000000-0000-4000-8000-000000000001') || '::uuid, ' ELSE '' END;
    admin_id_value := CASE WHEN app_id_type = 'uuid' THEN quote_literal('10000000-0000-4000-8000-000000000002') || '::uuid, ' ELSE '' END;
    superadmin_id_value := CASE WHEN app_id_type = 'uuid' THEN quote_literal('10000000-0000-4000-8000-000000000003') || '::uuid, ' ELSE '' END;
    grantor_id_value := CASE WHEN app_id_type = 'uuid' THEN quote_literal('10000000-0000-4000-8000-000000000004') || '::uuid, ' ELSE '' END;
    managed_rpc := format('public.manage_user_permissions_managed_roles(%s,%s,bigint[])', app_id_type, app_id_type);
    role_rpc := format('public.change_managed_user_role(%s,%s,text,text)', app_id_type, app_id_type);
    old_rpc := format('public.manage_user_permissions_user_only(%s,%s,bigint[])', app_id_type, app_id_type);
    original_rpc := format('public.manage_user_permissions(%s,%s,bigint[])', app_id_type, app_id_type);
    IF (SELECT COUNT(*) FROM public.role) <> 3 THEN
        RAISE EXCEPTION 'Expected 3 roles';
    END IF;
    IF (SELECT COUNT(*) FROM public.module) <> 7 THEN
        RAISE EXCEPTION 'Expected 7 modules';
    END IF;
    IF (SELECT COUNT(*) FROM public.rights) <> 37 THEN
        RAISE EXCEPTION 'Expected 37 rights';
    END IF;
    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.app_user'::regclass)
        OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.user_permission'::regclass) THEN
        RAISE EXCEPTION 'RLS must be enabled for app_user and user_permission';
    END IF;
    FOREACH protected_table IN ARRAY ARRAY['public.app_user', 'public.user_permission'] LOOP
        FOREACH public_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            FOREACH privilege_name IN ARRAY ARRAY[
                'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
            ] LOOP
                IF has_table_privilege(public_role, protected_table, privilege_name) THEN
                    RAISE EXCEPTION 'Public API role % has % on %', public_role, privilege_name, protected_table;
                END IF;
            END LOOP;
        END LOOP;
    END LOOP;
    FOREACH protected_table IN ARRAY ARRAY[
        'public."CUSTOMER"', 'public."PRODUCT"', 'public."PRICEHIST"',
        'public."DEPARTMENT"', 'public."JOB"', 'public."EMPLOYEE"',
        'public."JOBHISTORY"', 'public."SALES"', 'public."SALESDETAIL"',
        'public."PAYMENT"'
    ] LOOP
        IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = protected_table::regclass) THEN
            RAISE EXCEPTION 'RLS must be enabled for %', protected_table;
        END IF;
        FOREACH public_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
            FOREACH privilege_name IN ARRAY ARRAY[
                'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
            ] LOOP
                IF has_table_privilege(public_role, protected_table, privilege_name) THEN
                    RAISE EXCEPTION 'Public API role % has % on %', public_role, privilege_name, protected_table;
                END IF;
            END LOOP;
        END LOOP;
        IF NOT has_table_privilege('service_role', protected_table, 'SELECT') THEN
            RAISE EXCEPTION 'service_role must be able to read %', protected_table;
        END IF;
    END LOOP;
    FOREACH public_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_table_privilege(public_role, 'public.v_user_effective_rights', 'SELECT') THEN
            RAISE EXCEPTION 'Public API role % can read effective rights', public_role;
        END IF;
    END LOOP;
    IF NOT has_table_privilege('service_role', 'public.v_user_effective_rights', 'SELECT') THEN
        RAISE EXCEPTION 'service_role must be able to read effective rights';
    END IF;
    id_sequence := pg_get_serial_sequence('public.app_user', 'id');
    IF NOT has_table_privilege('service_role', 'public.app_user', 'INSERT')
        OR NOT has_table_privilege('service_role', 'public.app_user', 'UPDATE')
        OR (app_id_type = 'bigint' AND id_sequence IS NULL)
        OR (id_sequence IS NOT NULL AND NOT has_sequence_privilege('service_role', id_sequence, 'USAGE')) THEN
        RAISE EXCEPTION 'Server service_role must retain app_user write and identity-sequence access';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.user_permission', 'SELECT')
        OR has_table_privilege('service_role', 'public.user_permission', 'INSERT')
        OR has_table_privilege('service_role', 'public.user_permission', 'UPDATE')
        OR has_table_privilege('service_role', 'public.user_permission', 'DELETE') THEN
        RAISE EXCEPTION 'service_role must read permissions but cannot write them directly';
    END IF;
    IF NOT has_function_privilege('service_role', managed_rpc, 'EXECUTE')
        OR NOT has_function_privilege('service_role', role_rpc, 'EXECUTE')
        OR has_function_privilege('service_role', original_rpc, 'EXECUTE')
        OR has_function_privilege('service_role', old_rpc, 'EXECUTE') THEN
        RAISE EXCEPTION 'Permission and role RPC grants do not match migrations 019 and 020';
    END IF;
    FOREACH public_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        IF has_function_privilege(public_role, managed_rpc, 'EXECUTE')
            OR has_function_privilege(public_role, role_rpc, 'EXECUTE') THEN
            RAISE EXCEPTION 'Public API role % can execute a privileged management RPC', public_role;
        END IF;
    END LOOP;
    IF EXISTS (
        SELECT 1 FROM (VALUES
            ('Customer', 3),
            ('Departments', 3),
            ('Human Resources', 10),
            ('Product', 6),
            ('Sales', 7),
            ('Reports', 7)
        ) AS expected(module_name, expected_count)
        LEFT JOIN public.v_rights_count_by_module actual USING (module_name)
        WHERE actual.rights_count IS DISTINCT FROM expected.expected_count
    ) THEN
        RAISE EXCEPTION 'Rights-per-module counts do not match the guide';
    END IF;

    SELECT id INTO user_role_id FROM public.role WHERE name = 'User';
    SELECT id INTO admin_role_id FROM public.role WHERE name = 'Admin';
    SELECT id INTO superadmin_role_id FROM public.role WHERE name = 'Superadmin';
    SELECT id INTO test_right_id FROM public.rights WHERE code = 'CUSTOMER_ADD';
    SELECT id INTO second_right_id FROM public.rights WHERE code = 'CUSTOMER_EDIT';
    SELECT module_id INTO test_module_id FROM public.rights WHERE id = test_right_id;

    EXECUTE format($insert$
        INSERT INTO public.app_user (%sfirst_name, last_name, email, auth_user_id)
        VALUES (%s'Verify', 'DefaultRole', 'Verify.User@Example.invalid', '00000000-0000-4000-8000-000000000001')
        RETURNING id
    $insert$, id_column, user_id_value) INTO test_user_id;

    SELECT account.email, role.name, account.approval_status
    INTO stored_email, stored_role, stored_approval_status
    FROM public.app_user account
    JOIN public.role role ON role.id = account.role_id
    WHERE account.id = test_user_id;
    IF stored_email <> 'verify.user@example.invalid'
        OR stored_role <> 'User'
        OR stored_approval_status <> 'Pending' THEN
        RAISE EXCEPTION 'Email normalization, default User role, or Pending approval default failed';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights
        WHERE user_id = test_user_id AND granted
    ) THEN
        RAISE EXCEPTION 'Pending app_user must not receive effective rights';
    END IF;

    EXECUTE format($insert$
        INSERT INTO public.app_user (%sfirst_name, last_name, email, role_id, auth_user_id, approval_status, email_verified_at)
        VALUES (%s'Verify', 'Admin', 'verify.admin@example.invalid', $1,
            '00000000-0000-4000-8000-000000000002', 'Approved', CURRENT_TIMESTAMP)
        RETURNING id
    $insert$, id_column, admin_id_value) INTO test_admin_id USING admin_role_id;
    -- Keep the permission grantor separate from the Admin promoted for the guard test.
    EXECUTE format($insert$
        INSERT INTO public.app_user (%sfirst_name, last_name, email, role_id, auth_user_id, approval_status, email_verified_at)
        VALUES (%s'Verify', 'Grantor', 'verify.grantor@example.invalid', $1,
            '00000000-0000-4000-8000-000000000004', 'Approved', CURRENT_TIMESTAMP)
        RETURNING id
    $insert$, id_column, grantor_id_value) INTO test_grantor_id USING admin_role_id;
    EXECUTE format($insert$
        INSERT INTO public.app_user (%sfirst_name, last_name, email, role_id, auth_user_id, approval_status, email_verified_at)
        VALUES (%s'Verify', 'Superadmin', 'verify.superadmin@example.invalid', $1,
            '00000000-0000-4000-8000-000000000003', 'Approved', CURRENT_TIMESTAMP)
        RETURNING id
    $insert$, id_column, superadmin_id_value) INTO test_superadmin_id USING superadmin_role_id;

    -- Test deletion before permission foreign keys reference this Superadmin.
    denied := FALSE;
    BEGIN
        DELETE FROM public.app_user WHERE id = test_superadmin_id;
    EXCEPTION WHEN restrict_violation THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Last Superadmin guard did not block deletion';
    END IF;

    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights
    WHERE user_id = test_admin_id AND granted;
    IF effective_count <> 37 OR EXISTS (
        SELECT 1 FROM public.user_permission WHERE user_id = test_admin_id
    ) THEN
        RAISE EXCEPTION 'Approved Admin must receive all 37 rights implicitly without grants';
    END IF;

    UPDATE public.app_user SET approval_status = 'Pending' WHERE id = test_admin_id;
    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights WHERE user_id = test_admin_id;
    IF effective_count <> 37 OR EXISTS (
        SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_admin_id AND granted
    ) THEN
        RAISE EXCEPTION 'Pending Admin must not receive effective rights';
    END IF;
    UPDATE public.app_user SET approval_status = 'Approved' WHERE id = test_admin_id;
    IF NOT public.change_managed_user_role(test_superadmin_id, test_admin_id, 'Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Superadmin promotion failed before pending eligibility test';
    END IF;
    UPDATE public.app_user SET approval_status = 'Pending' WHERE id = test_admin_id;
    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights WHERE user_id = test_admin_id;
    IF effective_count <> 37 OR EXISTS (
        SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_admin_id AND granted
    ) THEN
        RAISE EXCEPTION 'Pending Superadmin must not receive effective rights';
    END IF;
    UPDATE public.app_user SET approval_status = 'Approved' WHERE id = test_admin_id;
    IF NOT public.change_managed_user_role(test_superadmin_id, test_admin_id, 'Superadmin', 'Admin') THEN
        RAISE EXCEPTION 'Superadmin demotion failed after pending eligibility test';
    END IF;
    UPDATE public.app_user SET is_blocked = TRUE WHERE id = test_admin_id;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights
        WHERE user_id = test_admin_id AND granted
    ) THEN
        RAISE EXCEPTION 'Blocked Admin must not receive implicit rights';
    END IF;
    UPDATE public.app_user SET is_blocked = FALSE WHERE id = test_admin_id;

    denied := FALSE;
    BEGIN
        UPDATE public.app_user SET approval_status = 'Waiting' WHERE id = test_user_id;
    EXCEPTION WHEN check_violation THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Invalid approval_status unexpectedly succeeded';
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'app_user'
          AND column_name IN ('password_hash', 'must_set_password')
    ) THEN
        RAISE EXCEPTION 'Supabase-managed password columns remain in app_user';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_superadmin_id, test_user_id, ARRAY[test_right_id]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied OR EXISTS (SELECT 1 FROM public.user_permission WHERE user_id = test_user_id) THEN
        RAISE EXCEPTION 'Pending targets must not receive explicit grants';
    END IF;

    UPDATE public.app_user SET approval_status = 'Approved', email_verified_at = CURRENT_TIMESTAMP
    WHERE id = test_user_id;
    IF EXISTS (SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted) THEN
        RAISE EXCEPTION 'Approved User without explicit grants must not receive effective rights';
    END IF;

    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_admin_id, ARRAY[test_right_id]
    );
    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights WHERE user_id = test_admin_id AND granted;
    IF effective_count <> 37 THEN
        RAISE EXCEPTION 'Admin must retain implicit rights after an explicit grant';
    END IF;
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_admin_id, ARRAY[]::BIGINT[]
    );
    IF (SELECT COUNT(*) FROM public.v_user_effective_rights
        WHERE user_id = test_admin_id AND granted) <> 37
        OR NOT EXISTS (
            SELECT 1 FROM public.user_permission
            WHERE user_id = test_admin_id AND right_id = test_right_id AND status = 'Inactive'
        ) THEN
        RAISE EXCEPTION 'Revoking an Admin grant must retain its row and implicit access';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_grantor_id, test_admin_id, ARRAY[test_right_id]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Admin unexpectedly managed Admin rights';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_superadmin_id, test_superadmin_id, ARRAY[test_right_id]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Superadmin unexpectedly received an explicit assignment';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_grantor_id, test_superadmin_id, ARRAY[test_right_id]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Admin unexpectedly managed Superadmin rights';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_user_id, test_user_id, ARRAY[test_right_id]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'User unexpectedly managed rights';
    END IF;

    PERFORM public.manage_user_permissions_managed_roles(
        test_grantor_id, test_user_id, ARRAY[test_right_id]
    );
    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted;
    IF effective_count <> 1 THEN
        RAISE EXCEPTION 'Admin-to-User grant must give only the selected right';
    END IF;
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[]::BIGINT[]
    );
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );
    SELECT status, stamp INTO permission_status, permission_stamp
    FROM public.user_permission permission
    WHERE permission.user_id = test_user_id AND permission.right_id = test_right_id;
    IF permission_status IS DISTINCT FROM 'Active'
        OR COALESCE(permission_stamp NOT LIKE 'RESTORED %', TRUE) THEN
        RAISE EXCEPTION 'Superadmin must be able to restore a User grant';
    END IF;

    UPDATE public.app_user SET is_blocked = TRUE WHERE id = test_user_id;
    IF EXISTS (SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted)
        OR NOT EXISTS (
            SELECT 1 FROM public.user_permission
            WHERE user_id = test_user_id AND right_id = test_right_id AND status = 'Active'
        ) THEN
        RAISE EXCEPTION 'Blocked User must lose effective access while retaining permission history';
    END IF;
    UPDATE public.app_user SET is_blocked = FALSE WHERE id = test_user_id;
    UPDATE public.app_user SET approval_status = 'Pending' WHERE id = test_user_id;
    IF EXISTS (SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted) THEN
        RAISE EXCEPTION 'Pending User with an active historical grant must not have effective access';
    END IF;
    IF public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'User') THEN
        RAISE EXCEPTION 'Pending User unexpectedly passed role confirmation';
    END IF;
    UPDATE public.app_user SET approval_status = 'Approved' WHERE id = test_user_id;

    PERFORM public.manage_user_permissions_managed_roles(
        test_grantor_id, test_user_id, ARRAY[]::BIGINT[]
    );
    SELECT status, stamp INTO permission_status, permission_stamp
        FROM public.user_permission permission
        WHERE permission.user_id = test_user_id AND permission.right_id = test_right_id;
    IF permission_status IS DISTINCT FROM 'Inactive'
        OR COALESCE(permission_stamp NOT LIKE 'DELETED %', TRUE) THEN
        RAISE EXCEPTION 'Unticking must soft-delete and update the stamp';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted
    ) THEN
        RAISE EXCEPTION 'An inactive User grant must not confer effective rights';
    END IF;

    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );
    SELECT status, stamp INTO permission_status, permission_stamp
        FROM public.user_permission permission
        WHERE permission.user_id = test_user_id AND permission.right_id = test_right_id;
    IF permission_status IS DISTINCT FROM 'Active'
        OR COALESCE(permission_stamp NOT LIKE 'RESTORED %', TRUE) THEN
        RAISE EXCEPTION 'Reticking must reactivate the same row and update the stamp';
    END IF;

    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id, second_right_id]
    );
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );
    SELECT stamp INTO inactive_stamp FROM public.user_permission
    WHERE user_id = test_user_id AND right_id = second_right_id AND status = 'Inactive';
    IF inactive_stamp IS NULL THEN
        RAISE EXCEPTION 'Expected an inactive historical grant before role changes';
    END IF;

    IF NOT public.change_managed_user_role(test_grantor_id, test_user_id, 'User', 'User') THEN
        RAISE EXCEPTION 'Eligible Admin could not confirm an eligible User role';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.user_permission
        WHERE user_id = test_user_id AND right_id = test_right_id AND status = 'Active'
    ) THEN
        RAISE EXCEPTION 'Confirming the User role unexpectedly changed rights';
    END IF;
    IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'User') THEN
        RAISE EXCEPTION 'Superadmin could not confirm an eligible User role';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.change_managed_user_role(test_user_id, test_user_id, 'User', 'User');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'User unexpectedly confirmed a role';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.change_managed_user_role(test_grantor_id, test_admin_id, 'Admin', 'User');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Admin unexpectedly demoted an Admin';
    END IF;
    IF public.change_managed_user_role(test_grantor_id, test_admin_id, 'User', 'User') THEN
        RAISE EXCEPTION 'Admin unexpectedly confirmed an Admin as a User';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.change_managed_user_role(test_grantor_id, test_user_id, 'User', 'Admin');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Admin unexpectedly changed a managed role';
    END IF;
    PERFORM set_config('app.user_id', test_grantor_id::TEXT, TRUE);
    denied := FALSE;
    BEGIN
        UPDATE public.app_user SET role_id = admin_role_id WHERE id = test_user_id;
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Direct unauthorized managed role change unexpectedly succeeded';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.change_managed_user_role(test_grantor_id, test_user_id, 'User', 'Superadmin');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Admin unexpectedly promoted a User to Superadmin';
    END IF;
    IF public.change_managed_user_role(test_superadmin_id, test_user_id, 'Admin', 'User') THEN
        RAISE EXCEPTION 'Stale expected role unexpectedly changed the target';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.app_user account
        JOIN public.role role ON role.id = account.role_id
        JOIN public.user_permission permission ON permission.user_id = account.id
        WHERE account.id = test_user_id AND role.name = 'User'
          AND permission.right_id = test_right_id AND permission.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'Denied or stale role change modified the target or its grant';
    END IF;

    UPDATE public.app_user SET is_blocked = TRUE WHERE id = test_user_id;
    IF public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Admin') THEN
        RAISE EXCEPTION 'Blocked target unexpectedly changed role';
    END IF;
    IF public.change_managed_user_role(test_grantor_id, test_user_id, 'User', 'User') THEN
        RAISE EXCEPTION 'Blocked target unexpectedly passed Admin role confirmation';
    END IF;
    UPDATE public.app_user SET is_blocked = FALSE WHERE id = test_user_id;
    UPDATE public.app_user SET status = 'Inactive' WHERE id = test_user_id;
    IF public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Admin') THEN
        RAISE EXCEPTION 'Inactive target unexpectedly changed role';
    END IF;
    UPDATE public.app_user SET status = 'Active' WHERE id = test_user_id;
    UPDATE public.app_user SET approval_status = 'Rejected' WHERE id = test_user_id;
    IF public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Admin') THEN
        RAISE EXCEPTION 'Rejected target unexpectedly changed role';
    END IF;
    UPDATE public.app_user SET approval_status = 'Approved' WHERE id = test_user_id;
    UPDATE public.app_user SET is_blocked = TRUE WHERE id = test_grantor_id;
    denied := FALSE;
    BEGIN
        PERFORM public.change_managed_user_role(test_grantor_id, test_user_id, 'User', 'User');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Blocked Admin unexpectedly confirmed a role';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.manage_user_permissions_managed_roles(
            test_grantor_id, test_user_id, ARRAY[]::BIGINT[]
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    UPDATE public.app_user SET is_blocked = FALSE WHERE id = test_grantor_id;
    IF NOT denied THEN
        RAISE EXCEPTION 'Blocked Admin unexpectedly managed rights';
    END IF;

    SELECT granted_by, granted_at, stamp
    INTO original_grantor, original_granted_at, permission_stamp
    FROM public.user_permission
    WHERE user_id = test_user_id AND right_id = test_right_id;
    BEGIN
        IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Admin') THEN
            RAISE EXCEPTION 'Role change unexpectedly failed before rollback test';
        END IF;
        RAISE EXCEPTION 'force rollback of role and grants' USING ERRCODE = 'P9001';
    EXCEPTION WHEN SQLSTATE 'P9001' THEN
        NULL;
    END;
    IF NOT EXISTS (
        SELECT 1 FROM public.app_user account
        JOIN public.role role ON role.id = account.role_id
        JOIN public.user_permission permission ON permission.user_id = account.id
        WHERE account.id = test_user_id AND role.name = 'User'
          AND permission.right_id = test_right_id AND permission.status = 'Active'
          AND permission.granted_by = original_grantor
          AND permission.granted_at = original_granted_at
          AND permission.stamp = permission_stamp
    ) THEN
        RAISE EXCEPTION 'Rolled-back role change must preserve the role and grant';
    END IF;

    IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Admin') THEN
        RAISE EXCEPTION 'Superadmin could not promote eligible User';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM public.app_user account
        JOIN public.role role ON role.id = account.role_id
        JOIN public.user_permission permission ON permission.user_id = account.id
        WHERE account.id = test_user_id AND role.name = 'Admin'
          AND permission.right_id = test_right_id AND permission.status = 'Inactive'
          AND permission.granted_by = original_grantor
          AND permission.granted_at = original_granted_at
          AND permission.stamp LIKE 'DELETED verify.superadmin@example.invalid %'
    ) OR (SELECT COUNT(*) FROM public.v_user_effective_rights
          WHERE user_id = test_user_id AND granted) <> 37
      OR NOT EXISTS (
        SELECT 1 FROM public.user_permission
        WHERE user_id = test_user_id AND right_id = second_right_id
          AND status = 'Inactive' AND stamp = inactive_stamp
    ) THEN
        RAISE EXCEPTION 'Promotion must revoke active grants, retain inactive history, and grant implicit Admin rights';
    END IF;

    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );
    SELECT granted_by, granted_at INTO original_grantor, original_granted_at
    FROM public.user_permission
    WHERE user_id = test_user_id AND right_id = test_right_id;
    IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'Admin', 'User') THEN
        RAISE EXCEPTION 'Superadmin could not demote eligible Admin';
    END IF;
    IF (SELECT COUNT(*) FROM public.user_permission
        WHERE user_id = test_user_id AND right_id = test_right_id) <> 1
        OR NOT EXISTS (
            SELECT 1 FROM public.app_user account
            JOIN public.role role ON role.id = account.role_id
            JOIN public.user_permission permission ON permission.user_id = account.id
            WHERE account.id = test_user_id AND role.name = 'User'
              AND permission.right_id = test_right_id AND permission.status = 'Inactive'
              AND permission.granted_by = original_grantor
              AND permission.granted_at = original_granted_at
              AND permission.stamp LIKE 'DELETED verify.superadmin@example.invalid %'
        ) OR EXISTS (
            SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted
        ) OR NOT EXISTS (
            SELECT 1 FROM public.user_permission
            WHERE user_id = test_user_id AND right_id = second_right_id
              AND status = 'Inactive' AND stamp = inactive_stamp
        ) THEN
        RAISE EXCEPTION 'Demotion must revoke active grants while retaining their history';
    END IF;
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );
    IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'User', 'Superadmin') THEN
        RAISE EXCEPTION 'Superadmin could not promote eligible User to Superadmin';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.user_permission
        WHERE user_id = test_user_id AND status = 'Active'
    ) OR (SELECT COUNT(*) FROM public.v_user_effective_rights
          WHERE user_id = test_user_id AND granted) <> 37 THEN
        RAISE EXCEPTION 'Superadmin promotion must revoke explicit grants and grant implicit rights';
    END IF;
    IF NOT public.change_managed_user_role(test_superadmin_id, test_user_id, 'Superadmin', 'User') THEN
        RAISE EXCEPTION 'Superadmin could not demote another Superadmin';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted
    ) OR NOT EXISTS (
        SELECT 1 FROM public.user_permission
        WHERE user_id = test_user_id AND right_id = test_right_id AND status = 'Inactive'
    ) THEN
        RAISE EXCEPTION 'Superadmin demotion must not restore revoked grants';
    END IF;
    PERFORM public.manage_user_permissions_managed_roles(
        test_superadmin_id, test_user_id, ARRAY[test_right_id]
    );

    PERFORM set_config('app.user_id', test_user_id::TEXT, TRUE);
    denied := FALSE;
    BEGIN
                UPDATE public.user_permission SET status = 'Inactive'
                WHERE public.user_permission.user_id = test_user_id
                    AND public.user_permission.right_id = test_right_id;
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User account unexpectedly changed permissions';
    END IF;

    PERFORM set_config('app.user_id', test_admin_id::TEXT, TRUE);
    denied := FALSE;
    BEGIN
                DELETE FROM public.user_permission
                WHERE public.user_permission.user_id = test_user_id
                    AND public.user_permission.right_id = test_right_id;
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Physical permission delete unexpectedly succeeded';
    END IF;

    SELECT COUNT(*) INTO effective_count
    FROM public.v_user_effective_rights
    WHERE user_id = test_superadmin_id AND granted;
    IF effective_count <> 37 THEN
        RAISE EXCEPTION 'Superadmin should receive all 37 rights implicitly';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.user_permission
        WHERE public.user_permission.user_id = test_superadmin_id
    ) THEN
        RAISE EXCEPTION 'Superadmin should not need explicit permission rows';
    END IF;

    UPDATE public.app_user SET is_blocked = FALSE, status = 'Inactive'
    WHERE id = test_user_id;
    IF EXISTS (SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id) THEN
        RAISE EXCEPTION 'Inactive account must have no effective-rights rows';
    END IF;
    UPDATE public.app_user SET status = 'Active', approval_status = 'Rejected'
    WHERE id = test_user_id;
    IF EXISTS (SELECT 1 FROM public.v_user_effective_rights WHERE user_id = test_user_id AND granted) THEN
        RAISE EXCEPTION 'Rejected account must not receive effective rights';
    END IF;
    UPDATE public.app_user SET approval_status = 'Approved' WHERE id = test_user_id;

    UPDATE public.rights SET status = 'Inactive' WHERE id = test_right_id;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights
        WHERE user_id IN (test_user_id, test_admin_id, test_superadmin_id)
          AND right_code = 'CUSTOMER_ADD'
    ) THEN
        RAISE EXCEPTION 'Inactive right must be absent for every role';
    END IF;
    UPDATE public.rights SET status = 'Active' WHERE id = test_right_id;

    UPDATE public.module SET status = 'Inactive' WHERE id = test_module_id;
    IF EXISTS (
        SELECT 1 FROM public.v_user_effective_rights
        WHERE user_id IN (test_user_id, test_admin_id, test_superadmin_id)
          AND module_code = 'CUSTOMER'
    ) THEN
        RAISE EXCEPTION 'Inactive module must be absent for every role';
    END IF;
    UPDATE public.module SET status = 'Active' WHERE id = test_module_id;
END;
$$;

-- Last active Superadmin guard (migration 008). Every failing change must be rejected.
DO $$
DECLARE
    sa_id public.app_user.id%TYPE;
    second_id public.app_user.id%TYPE;
    sa_role public.role.id%TYPE;
    admin_role public.role.id%TYPE;
    attempt TEXT;
    denied BOOLEAN;
BEGIN
    SELECT id INTO sa_role FROM public.role WHERE name = 'Superadmin';
    SELECT id INTO admin_role FROM public.role WHERE name = 'Admin';
    SELECT id INTO sa_id FROM public.app_user WHERE email = 'verify.superadmin@example.invalid';
    PERFORM set_config('app.user_id', sa_id::TEXT, TRUE);

    FOREACH attempt IN ARRAY ARRAY[
        'demote', 'block', 'inactivate', 'reject', 'truncate', 'deactivate_role'
    ] LOOP
        denied := FALSE;
        BEGIN
            IF attempt = 'demote' THEN
                UPDATE public.app_user SET role_id = admin_role WHERE id = sa_id;
            ELSIF attempt = 'block' THEN
                UPDATE public.app_user SET is_blocked = TRUE WHERE id = sa_id;
            ELSIF attempt = 'inactivate' THEN
                UPDATE public.app_user SET status = 'Inactive' WHERE id = sa_id;
            ELSIF attempt = 'reject' THEN
                UPDATE public.app_user SET approval_status = 'Rejected' WHERE id = sa_id;
            ELSIF attempt = 'truncate' THEN
                TRUNCATE public.app_user CASCADE;
            ELSE
                UPDATE public.role SET status = 'Inactive' WHERE id = sa_role;
            END IF;
        EXCEPTION WHEN restrict_violation THEN
            denied := TRUE;
        END;
        IF NOT denied THEN
            RAISE EXCEPTION 'Last Superadmin guard did not block: %', attempt;
        END IF;
    END LOOP;

    -- With a second eligible Superadmin, the first can be demoted or blocked.
    UPDATE public.app_user SET role_id = sa_role
    WHERE email = 'verify.admin@example.invalid'
    RETURNING id INTO second_id;

    UPDATE public.app_user SET role_id = admin_role WHERE id = sa_id;
    PERFORM set_config('app.user_id', second_id::TEXT, TRUE);
    UPDATE public.app_user SET role_id = sa_role WHERE id = sa_id;
    UPDATE public.app_user SET is_blocked = TRUE WHERE id = sa_id;

    -- The remaining Superadmin is now the last one and is protected again.
    denied := FALSE;
    BEGIN
        UPDATE public.app_user SET role_id = admin_role WHERE id = second_id;
    EXCEPTION WHEN restrict_violation THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Last Superadmin guard did not protect the remaining Superadmin';
    END IF;
END;
$$;

ROLLBACK;