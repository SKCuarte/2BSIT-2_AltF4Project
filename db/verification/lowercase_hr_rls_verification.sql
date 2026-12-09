BEGIN;

DO $database_guard$
BEGIN
    IF current_database() <> 'hope_test_development' THEN
        RAISE EXCEPTION
            'Lowercase HR RLS verification is restricted to hope_test_development';
    END IF;
END;
$database_guard$;

DO $rls_and_grants$
DECLARE
    expected_table RECORD;
    table_is_rls_enabled BOOLEAN;
    api_role TEXT;
    privilege_name TEXT;
    service_role_bypasses_rls BOOLEAN;
BEGIN
    SELECT role_info.rolbypassrls
    INTO service_role_bypasses_rls
    FROM pg_catalog.pg_roles AS role_info
    WHERE role_info.rolname = 'service_role';

    IF service_role_bypasses_rls IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'service_role must retain RLS bypass access';
    END IF;

    FOR expected_table IN
        SELECT table_name
        FROM (VALUES
            ('employee'),
            ('department'),
            ('job'),
            ('jobhistory')
        ) AS hr_tables(table_name)
    LOOP
        SELECT relation.relrowsecurity
        INTO table_is_rls_enabled
        FROM pg_catalog.pg_class AS relation
        WHERE relation.oid =
            pg_catalog.to_regclass('public.' || expected_table.table_name)
          AND relation.relkind IN ('r', 'p');

        IF table_is_rls_enabled IS DISTINCT FROM TRUE THEN
            RAISE EXCEPTION
                'RLS is not enabled on public.%', expected_table.table_name;
        END IF;

        FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated']
        LOOP
            FOREACH privilege_name IN ARRAY ARRAY[
                'SELECT', 'INSERT', 'UPDATE', 'DELETE',
                'TRUNCATE', 'REFERENCES', 'TRIGGER'
            ]
            LOOP
                IF pg_catalog.has_table_privilege(
                    api_role,
                    'public.' || expected_table.table_name,
                    privilege_name
                ) THEN
                    RAISE EXCEPTION
                        'Role % retains % privilege on public.%',
                        api_role, privilege_name, expected_table.table_name;
                END IF;
            END LOOP;
        END LOOP;

        FOREACH privilege_name IN ARRAY ARRAY[
            'SELECT', 'INSERT', 'UPDATE', 'DELETE',
            'TRUNCATE', 'REFERENCES', 'TRIGGER'
        ]
        LOOP
            IF NOT pg_catalog.has_table_privilege(
                'service_role',
                'public.' || expected_table.table_name,
                privilege_name
            ) THEN
                RAISE EXCEPTION
                    'service_role lacks % privilege on public.%',
                    privilege_name, expected_table.table_name;
            END IF;
        END LOOP;
    END LOOP;
END;
$rls_and_grants$;

DO $hr_rpc_grants$
DECLARE
    function_signature TEXT;
BEGIN
    FOREACH function_signature IN ARRAY ARRAY[
        'public.manage_department(text,text,text,uuid)',
        'public.manage_job(text,text,text,uuid)',
        'public.manage_employee(text,text,text,text,text,date,date,date,uuid)',
        'public.manage_employee_transition(text,text,uuid)',
        'public.manage_jobhistory(text,text,text,date,text,text,date,numeric,uuid)',
        'public.employee_current_job(date)'
    ]
    LOOP
        IF pg_catalog.to_regprocedure(function_signature) IS NULL THEN
            RAISE EXCEPTION
                'Expected existing HR function % is missing', function_signature;
        END IF;

        IF NOT pg_catalog.has_function_privilege(
            'service_role', function_signature, 'EXECUTE'
        ) THEN
            RAISE EXCEPTION
                'service_role cannot execute existing HR function %',
                function_signature;
        END IF;

        IF pg_catalog.has_function_privilege(
                'anon', function_signature, 'EXECUTE'
            )
            OR pg_catalog.has_function_privilege(
                'authenticated', function_signature, 'EXECUTE'
            ) THEN
            RAISE EXCEPTION
                'API roles must not execute HR function % directly',
                function_signature;
        END IF;
    END LOOP;
END;
$hr_rpc_grants$;

ROLLBACK;
