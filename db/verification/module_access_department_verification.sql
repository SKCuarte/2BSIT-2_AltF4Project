BEGIN;

DO $verification$
DECLARE
    app_user_id_type TEXT;
    module_access_signature TEXT;
    combined_access_signature TEXT;
    expected_trigger RECORD;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    module_access_signature := pg_catalog.format(
        'public.manage_user_module_access(%s,%s,bigint[])',
        app_user_id_type, app_user_id_type
    );
    combined_access_signature := pg_catalog.format(
        'public.manage_user_access_managed_roles(%s,%s,bigint[],bigint[])',
        app_user_id_type, app_user_id_type
    );

    IF (SELECT COUNT(*) FROM public.module) <> 7
        OR (SELECT COUNT(*) FROM public.rights) <> 37 THEN
        RAISE EXCEPTION 'Expected seven modules and the existing 37 action rights';
    END IF;

    IF EXISTS (
        SELECT expected.code, expected.action
        FROM (VALUES
            ('DEPARTMENT_ADD', 'ADD_DEPARTMENT'),
            ('DEPARTMENT_EDIT', 'EDIT_DEPARTMENT'),
            ('DEPARTMENT_DELETE', 'DELETE_DEPARTMENT')
        ) AS expected(code, action)
        LEFT JOIN public.rights AS permission
          ON permission.code = expected.code
         AND permission.action = expected.action
        LEFT JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'DEPARTMENT'
        WHERE permission.id IS NULL OR module.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Existing Department action rights must belong to the separate Department module';
    END IF;

    IF (SELECT COUNT(*)
        FROM public.rights AS permission
        JOIN public.module AS module ON module.id = permission.module_id
        WHERE module.code = 'HR') <> 10 THEN
        RAISE EXCEPTION 'Human Resources must retain its ten non-Department action rights';
    END IF;

    IF NOT (SELECT relrowsecurity
            FROM pg_catalog.pg_class
            WHERE oid = 'public.user_module_access'::regclass)
        OR (SELECT COUNT(*)
            FROM pg_catalog.pg_constraint
            WHERE conrelid = 'public.user_module_access'::regclass
              AND contype = 'f'
              AND confdeltype = 'r') <> 3 THEN
        RAISE EXCEPTION 'Module access must use RLS and restrictive foreign keys';
    END IF;

    IF NOT has_table_privilege('service_role', 'public.user_module_access', 'SELECT')
        OR has_table_privilege('service_role', 'public.user_module_access', 'INSERT')
        OR has_table_privilege('service_role', 'public.user_module_access', 'UPDATE')
        OR has_table_privilege('service_role', 'public.user_module_access', 'DELETE')
        OR has_table_privilege('anon', 'public.user_module_access', 'SELECT')
        OR has_table_privilege('authenticated', 'public.user_module_access', 'SELECT') THEN
        RAISE EXCEPTION 'Only service_role may read module access; writes must use the RPC';
    END IF;

    IF pg_catalog.to_regprocedure(module_access_signature) IS NULL
        OR pg_catalog.to_regprocedure(combined_access_signature) IS NULL
        OR NOT has_function_privilege('service_role', module_access_signature, 'EXECUTE')
        OR NOT has_function_privilege('service_role', combined_access_signature, 'EXECUTE')
        OR has_function_privilege('anon', module_access_signature, 'EXECUTE')
        OR has_function_privilege('authenticated', module_access_signature, 'EXECUTE')
        OR has_function_privilege('anon', combined_access_signature, 'EXECUTE')
        OR has_function_privilege('authenticated', combined_access_signature, 'EXECUTE') THEN
        RAISE EXCEPTION 'Module access RPCs must be callable only by service_role';
    END IF;

    IF NOT has_function_privilege(
        'service_role',
        'public.manage_department(text,text,text,uuid)',
        'EXECUTE'
    ) OR has_function_privilege(
        'anon',
        'public.manage_department(text,text,text,uuid)',
        'EXECUTE'
    ) OR has_function_privilege(
        'authenticated',
        'public.manage_department(text,text,text,uuid)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'Department CRUD RPC must be callable only by service_role';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('department_bu_check', 19, 'public.trg_check_children()', 0, ''),
            ('department_biu_stamp', 23, 'public.trg_set_stamp()', 0, ''),
            ('department_bd_block', 11, 'public.trg_block_hard_delete()', 0, ''),
            ('department_bt_block', 34, 'public.trg_block_hard_delete()', 0, ''),
            ('department_aiu_audit', 21, 'public.trg_audit_log()', 1, '64657074636f646500')
        ) AS required_triggers(trigger_name, trigger_type, function_name, argument_count, argument_hex)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            JOIN pg_catalog.pg_class AS table_info
              ON table_info.oid = trigger_info.tgrelid
            JOIN pg_catalog.pg_namespace AS table_schema
              ON table_schema.oid = table_info.relnamespace
            WHERE table_schema.nspname = 'public'
              AND table_info.relname = 'department'
              AND trigger_info.tgname = expected_trigger.trigger_name
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled = 'O'
              AND trigger_info.tgtype = expected_trigger.trigger_type
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure(expected_trigger.function_name)
              AND trigger_info.tgnargs = expected_trigger.argument_count
              AND pg_catalog.encode(trigger_info.tgargs, 'hex') =
                  expected_trigger.argument_hex
              AND trigger_info.tgqual IS NULL
        ) THEN
            RAISE EXCEPTION
                'Existing Department trigger % must remain enabled and unchanged',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;
END;
$verification$;

ROLLBACK;
