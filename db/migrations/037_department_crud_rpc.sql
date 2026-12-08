

DO $department_code_alignment$
DECLARE
    department_code_type TEXT;
    department_code_not_null BOOLEAN;
    jobhistory_department_code_type TEXT;
    jobhistory_department_code_not_null BOOLEAN;
    jobhistory_fk_name TEXT;
    jobhistory_fk_definition TEXT;
    had_department_active_view BOOLEAN := FALSE;
    had_jobhistory_active_view BOOLEAN := FALSE;
    needs_alignment BOOLEAN;
BEGIN
    IF pg_catalog.to_regclass('public.department') IS NULL
        OR pg_catalog.to_regclass('public.jobhistory') IS NULL THEN
        RAISE EXCEPTION
            'Department CRUD requires the existing Department and Job History tables';
    END IF;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod),
           attribute.attnotnull
    INTO department_code_type, department_code_not_null
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.department'::regclass
      AND attribute.attname = 'deptcode'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod),
           attribute.attnotnull
    INTO jobhistory_department_code_type,
         jobhistory_department_code_not_null
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.jobhistory'::regclass
      AND attribute.attname = 'deptcode'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    IF department_code_type NOT IN (
            'character varying(3)', 'character varying(5)'
        )
        OR department_code_not_null IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION
            'Department CRUD can only widen public.department.deptcode from VARCHAR(3) to VARCHAR(5)';
    END IF;

    IF jobhistory_department_code_type NOT IN (
            'character varying(4)', 'character varying(5)'
        )
        OR jobhistory_department_code_not_null IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION
            'Department CRUD can only widen nullable public.jobhistory.deptcode from VARCHAR(4) to VARCHAR(5)';
    END IF;

    SELECT constraint_info.conname,
           pg_catalog.pg_get_constraintdef(constraint_info.oid, TRUE)
    INTO jobhistory_fk_name, jobhistory_fk_definition
    FROM pg_catalog.pg_constraint AS constraint_info
    JOIN pg_catalog.pg_attribute AS child_column
      ON child_column.attrelid = constraint_info.conrelid
     AND child_column.attname = 'deptcode'
     AND child_column.attnum = ANY(constraint_info.conkey)
    JOIN pg_catalog.pg_attribute AS parent_column
      ON parent_column.attrelid = constraint_info.confrelid
     AND parent_column.attname = 'deptcode'
     AND parent_column.attnum = ANY(constraint_info.confkey)
    WHERE constraint_info.contype = 'f'
      AND constraint_info.conrelid = 'public.jobhistory'::regclass
      AND constraint_info.confrelid = 'public.department'::regclass
      AND constraint_info.conkey = ARRAY[child_column.attnum]
      AND constraint_info.confkey = ARRAY[parent_column.attnum];

    IF jobhistory_fk_name IS NULL THEN
        RAISE EXCEPTION
            'Department CRUD requires the existing Job History Department foreign key';
    END IF;

    needs_alignment :=
        department_code_type <> 'character varying(5)'
        OR jobhistory_department_code_type <> 'character varying(5)';

    IF needs_alignment THEN
        IF pg_catalog.to_regclass('public.department_active') IS NOT NULL THEN
            IF (
                SELECT relation.relkind
                FROM pg_catalog.pg_class AS relation
                WHERE relation.oid =
                    pg_catalog.to_regclass('public.department_active')
            ) IS DISTINCT FROM 'v' THEN
                RAISE EXCEPTION
                    'public.department_active exists but is not a view';
            END IF;

            had_department_active_view := TRUE;
            DROP VIEW public.department_active;
        END IF;

        IF pg_catalog.to_regclass('public.jobhistory_active') IS NOT NULL THEN
            IF (
                SELECT relation.relkind
                FROM pg_catalog.pg_class AS relation
                WHERE relation.oid =
                    pg_catalog.to_regclass('public.jobhistory_active')
            ) IS DISTINCT FROM 'v' THEN
                RAISE EXCEPTION
                    'public.jobhistory_active exists but is not a view';
            END IF;

            had_jobhistory_active_view := TRUE;
            DROP VIEW public.jobhistory_active;
        END IF;

        -- Temporarily remove the existing FK so both column types
        -- can be widened. Its original definition is preserved below.
        EXECUTE pg_catalog.format(
            'ALTER TABLE public.jobhistory DROP CONSTRAINT %I',
            jobhistory_fk_name
        );

        IF department_code_type <> 'character varying(5)' THEN
            ALTER TABLE public.department
                ALTER COLUMN deptcode TYPE VARCHAR(5);
        END IF;

        IF jobhistory_department_code_type <> 'character varying(5)' THEN
            ALTER TABLE public.jobhistory
                ALTER COLUMN deptcode TYPE VARCHAR(5);
        END IF;

        EXECUTE pg_catalog.format(
            'ALTER TABLE public.jobhistory ADD CONSTRAINT %I %s',
            jobhistory_fk_name,
            jobhistory_fk_definition
        );

        IF had_department_active_view THEN
            CREATE VIEW public.department_active AS
            SELECT *
            FROM public.department
            WHERE NOT is_deleted;
        END IF;

        IF had_jobhistory_active_view THEN
            CREATE VIEW public.jobhistory_active AS
            SELECT *
            FROM public.jobhistory
            WHERE NOT is_deleted;
        END IF;
    END IF;
END;
$department_code_alignment$;



DO $preflight$
DECLARE
    expected_column RECORD;
    expected_trigger RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.department') IS NULL
        OR pg_catalog.to_regclass('public.jobhistory') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regclass('public.user_module_access') IS NULL THEN
        RAISE EXCEPTION
            'Department CRUD requires the lowercase Department schema, audit log, and module access';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('department', 'deptcode', 'character varying(5)', TRUE),
            ('department', 'deptname', 'character varying(20)', FALSE),
            ('department', 'is_deleted', 'boolean', TRUE),
            ('department', 'stamp', 'character varying(60)', FALSE),
            ('jobhistory', 'deptcode', 'character varying(5)', FALSE),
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
                'Department CRUD requires public.%.% with the expected type and nullability',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_block_hard_delete()') IS NULL
        OR pg_catalog.to_regprocedure('public.manage_user_access_managed_roles(bigint,bigint,bigint[],bigint[])') IS NULL
           AND pg_catalog.to_regprocedure('public.manage_user_access_managed_roles(uuid,uuid,bigint[],bigint[])') IS NULL THEN
        RAISE EXCEPTION
            'Department CRUD requires the existing guard/audit functions and module-access RPC';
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
                'Department CRUD requires enabled public.department.% bound to the existing database function',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;
END;
$preflight$;


CREATE FUNCTION public.manage_department(
    p_action TEXT,
    p_deptcode TEXT,
    p_deptname TEXT,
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
        OR p_deptcode IS NULL
        OR p_deptcode <> pg_catalog.btrim(p_deptcode)
        OR pg_catalog.btrim(p_deptcode) = ''
        OR pg_catalog.char_length(p_deptcode) > 5
        OR p_deptcode ~ '[[:cntrl:]]'
        OR p_actor_auth_user_id IS NULL
        OR (p_action IN ('ADD', 'EDIT') AND (
            p_deptname IS NULL
            OR pg_catalog.btrim(p_deptname) = ''
            OR pg_catalog.char_length(p_deptname) > 20
            OR p_deptname ~ '[[:cntrl:]]'
        ))
        OR (p_action IN ('DELETE', 'RESTORE') AND p_deptname IS NOT NULL) THEN
        RAISE EXCEPTION 'Invalid Department request'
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
        RAISE EXCEPTION 'The acting account is not eligible for this Department change'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'ADD' THEN
        required_right_code := 'DEPARTMENT_ADD';
    ELSIF p_action = 'EDIT' THEN
        required_right_code := 'DEPARTMENT_EDIT';
    ELSE
        required_right_code := 'DEPARTMENT_DELETE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        WHERE module.code = 'DEPARTMENT'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Department action is unavailable in the active rights catalogue'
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
         AND module.code = 'DEPARTMENT'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the required Department action right'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE'
        AND actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Only administrators can restore Departments'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.department (deptcode, deptname)
        VALUES (p_deptcode, p_deptname);
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSIF p_action = 'EDIT' THEN
        UPDATE public.department
        SET deptname = p_deptname
        WHERE deptcode = p_deptcode
          AND is_deleted = FALSE;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.department
        SET is_deleted = TRUE
        WHERE deptcode = p_deptcode
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.department
        SET is_deleted = FALSE
        WHERE deptcode = p_deptcode
          AND is_deleted = TRUE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;


ALTER FUNCTION public.manage_department(TEXT, TEXT, TEXT, UUID)
    OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.manage_department(
    TEXT, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_department(
    TEXT, TEXT, TEXT, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_department(TEXT, TEXT, TEXT, UUID) IS
    'Performs audited Department add/edit/soft-delete/restore operations through existing stamp, audit, child-record, and hard-delete protections. Restore is Admin/Superadmin-only; callable only by service_role.';
