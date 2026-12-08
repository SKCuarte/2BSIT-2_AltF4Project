DO $preflight$
DECLARE
    expected_column RECORD;
    expected_trigger RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.job') IS NULL
        OR pg_catalog.to_regclass('public.jobhistory') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL THEN
        RAISE EXCEPTION
            'Job CRUD requires the verified lowercase Job schema, audit log, and authorization tables';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('job', 'jobcode', 'character varying(5)', TRUE),
            ('job', 'jobdesc', 'character varying(20)', FALSE),
            ('job', 'is_deleted', 'boolean', TRUE),
            ('job', 'status', 'character varying(8)', TRUE),
            ('job', 'stamp', 'character varying(60)', FALSE),
            ('jobhistory', 'jobcode', 'character varying(5)', TRUE),
            ('jobhistory', 'is_deleted', 'boolean', TRUE)
        ) AS required_columns(table_name, column_name, formatted_type, is_not_null)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || expected_column.table_name)
              AND attribute.attname = expected_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
              AND pg_catalog.format_type(
                    attribute.atttypid, attribute.atttypmod
                  ) = expected_column.formatted_type
              AND attribute.attnotnull = expected_column.is_not_null
        ) THEN
            RAISE EXCEPTION
                'Job CRUD requires public.%.% with the verified type and nullability',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_block_hard_delete()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_sync_hopedb_status()') IS NULL THEN
        RAISE EXCEPTION
            'Job CRUD requires the existing guard, stamp, audit, hard-delete, and status-sync functions';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('job_bu_check', 19, 'public.trg_check_children()', 0, ''),
            ('job_biu_stamp', 23, 'public.trg_set_stamp()', 0, ''),
            ('job_biu_sync_status', 23, 'public.trg_sync_hopedb_status()', 0, ''),
            ('job_bd_block', 11, 'public.trg_block_hard_delete()', 0, ''),
            ('job_bt_block', 34, 'public.trg_block_hard_delete()', 0, ''),
            ('job_aiu_audit', 21, 'public.trg_audit_log()', 1, '6a6f62636f646500')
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
              AND table_info.relname = 'job'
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
                'Job CRUD requires enabled public.job.% bound to the existing database function',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;

    IF EXISTS (
        SELECT expected.code, expected.action
        FROM (VALUES
            ('JOB_ADD', 'ADD_JOB'),
            ('JOB_EDIT', 'EDIT_JOB'),
            ('JOB_DELETE', 'DELETE_JOB')
        ) AS expected(code, action)
        LEFT JOIN public.rights AS permission
          ON permission.code = expected.code
         AND permission.action = expected.action
         AND permission.status = 'Active'
        LEFT JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'HR'
         AND module.status = 'Active'
        WHERE permission.id IS NULL OR module.id IS NULL
    ) THEN
        RAISE EXCEPTION
            'Job CRUD requires the existing active HR Job Add, Edit, and Delete rights';
    END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.manage_job(
    p_action TEXT,
    p_jobcode TEXT,
    p_jobdesc TEXT,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    required_right_code TEXT;
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT', 'DELETE', 'RESTORE')
        OR p_jobcode IS NULL
        OR p_jobcode <> pg_catalog.btrim(p_jobcode)
        OR pg_catalog.btrim(p_jobcode) = ''
        OR pg_catalog.char_length(p_jobcode) > 5
        OR p_jobcode ~ '[[:cntrl:]]'
        OR p_actor_auth_user_id IS NULL
        OR (p_action IN ('ADD', 'EDIT') AND (
            p_jobdesc IS NOT NULL AND (
                pg_catalog.char_length(p_jobdesc) > 20
                OR p_jobdesc ~ '[[:cntrl:]]'
            )
        ))
        OR (p_action IN ('DELETE', 'RESTORE') AND p_jobdesc IS NOT NULL) THEN
        RAISE EXCEPTION 'Invalid Job request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email, actor_role.name
    INTO actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this Job change'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'ADD' THEN
        required_right_code := 'JOB_ADD';
    ELSIF p_action = 'EDIT' THEN
        required_right_code := 'JOB_EDIT';
    ELSE
        required_right_code := 'JOB_DELETE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        WHERE module.code = 'HR'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Job action is unavailable in the active rights catalogue'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role = 'User' AND NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS assignment
        JOIN public.rights AS permission
          ON permission.id = assignment.right_id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'HR'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the required Job action right'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE'
        AND actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Only administrators can restore Jobs'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.job (jobcode, jobdesc)
        VALUES (
            p_jobcode,
            NULLIF(pg_catalog.btrim(p_jobdesc), '')
        );
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSIF p_action = 'EDIT' THEN
        UPDATE public.job
        SET jobdesc = NULLIF(pg_catalog.btrim(p_jobdesc), '')
        WHERE jobcode = p_jobcode
          AND is_deleted = FALSE;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.job
        SET is_deleted = TRUE
        WHERE jobcode = p_jobcode
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.job
        SET is_deleted = FALSE
        WHERE jobcode = p_jobcode
          AND is_deleted = TRUE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_job(TEXT, TEXT, TEXT, UUID)
    OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.manage_job(
    TEXT, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_job(
    TEXT, TEXT, TEXT, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_job(TEXT, TEXT, TEXT, UUID) IS
    'Performs actor-authenticated Job add/edit/soft-delete/restore operations through the existing verified stamp, audit, status-sync, hard-delete, and active Job History protections.';
