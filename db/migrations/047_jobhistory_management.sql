-- Add actor-authorized Job History management through the existing audit triggers.
-- Requires the CI/MAIN-aligned Job History status column and existing
-- status-sync trigger; status remains synchronized with is_deleted.
DO $preflight$
DECLARE
    expected_column RECORD;
    expected_trigger RECORD;
    conflict_details TEXT;
BEGIN
    IF pg_catalog.to_regclass('public.jobhistory') IS NULL
        OR pg_catalog.to_regclass('public.employee') IS NULL
        OR pg_catalog.to_regclass('public.job') IS NULL
        OR pg_catalog.to_regclass('public.department') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL THEN
        RAISE EXCEPTION
            'Job History management requires the lowercase professor schema, audit, and authorization tables';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('jobhistory', 'empno', 'character varying(5)', TRUE),
            ('jobhistory', 'jobcode', 'character varying(5)', TRUE),
            ('jobhistory', 'effdate', 'date', TRUE),
            ('jobhistory', 'salary', 'numeric(10,2)', FALSE),
            ('jobhistory', 'deptcode', 'character varying(5)', FALSE),
            ('jobhistory', 'status', 'character varying(8)', TRUE),
            ('jobhistory', 'is_deleted', 'boolean', TRUE),
            ('jobhistory', 'stamp', 'character varying(60)', FALSE),
            ('employee', 'empno', 'character varying(5)', TRUE),
            ('employee', 'status', 'character varying(8)', TRUE),
            ('employee', 'is_deleted', 'boolean', TRUE),
            ('job', 'jobcode', 'character varying(5)', TRUE),
            ('job', 'jobdesc', 'character varying(20)', FALSE),
            ('job', 'status', 'character varying(8)', TRUE),
            ('job', 'is_deleted', 'boolean', TRUE),
            ('department', 'deptcode', 'character varying(5)', TRUE),
            ('department', 'deptname', 'character varying(20)', FALSE),
            ('department', 'is_deleted', 'boolean', TRUE),
            ('audit_log', 'table_name', 'character varying(30)', TRUE),
            ('audit_log', 'action', 'character varying(7)', TRUE),
            ('audit_log', 'record_key', 'character varying(60)', FALSE),
            ('audit_log', 'old_values', 'jsonb', FALSE),
            ('audit_log', 'new_values', 'jsonb', FALSE),
            ('audit_log', 'action_by', 'character varying(50)', TRUE),
            ('audit_log', 'action_at', 'timestamp with time zone', TRUE)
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
                'Job History management requires public.%.% with the expected type and nullability',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS primary_key
        WHERE primary_key.conrelid = 'public.jobhistory'::regclass
          AND primary_key.contype = 'p'
          AND primary_key.conkey = ARRAY[
              (SELECT attribute.attnum::SMALLINT
               FROM pg_catalog.pg_attribute AS attribute
               WHERE attribute.attrelid = 'public.jobhistory'::regclass
                 AND attribute.attname = 'empno'),
              (SELECT attribute.attnum::SMALLINT
               FROM pg_catalog.pg_attribute AS attribute
               WHERE attribute.attrelid = 'public.jobhistory'::regclass
                 AND attribute.attname = 'jobcode'),
              (SELECT attribute.attnum::SMALLINT
               FROM pg_catalog.pg_attribute AS attribute
               WHERE attribute.attrelid = 'public.jobhistory'::regclass
                 AND attribute.attname = 'effdate')
          ]::SMALLINT[]
    ) THEN
        RAISE EXCEPTION
            'Job History management requires the professor primary key (empno, jobcode, effdate)';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS salary_check
        WHERE salary_check.conrelid = 'public.jobhistory'::regclass
          AND salary_check.contype = 'c'
          AND pg_catalog.pg_get_expr(
                salary_check.conbin, salary_check.conrelid
              ) ~ 'salary >= [(]?0([.]0+)?'
    ) THEN
        RAISE EXCEPTION
            'Job History management requires the professor salary >= 0 constraint';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS status_check
        WHERE status_check.conrelid = 'public.jobhistory'::regclass
          AND status_check.contype = 'c'
          AND pg_catalog.pg_get_expr(
                status_check.conbin, status_check.conrelid
              ) ~ '''Active''.*''Inactive''|''Inactive''.*''Active'''
    ) THEN
        RAISE EXCEPTION
            'Job History management requires the Active/Inactive status constraint';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.jobhistory AS history
        WHERE NOT (
            (history.status = 'Active' AND history.is_deleted = FALSE)
            OR (history.status = 'Inactive' AND history.is_deleted = TRUE)
        )
    ) THEN
        RAISE EXCEPTION
            'Job History contains rows with inconsistent status and is_deleted values';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('employee', 'empno'),
            ('job', 'jobcode'),
            ('department', 'deptcode')
        ) AS parent(table_name, column_name)
        WHERE NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_constraint AS foreign_key
            WHERE foreign_key.conrelid = 'public.jobhistory'::regclass
              AND foreign_key.confrelid =
                  pg_catalog.to_regclass('public.' || parent.table_name)
              AND foreign_key.contype = 'f'
              AND foreign_key.confdeltype IN ('a', 'r')
              AND foreign_key.conkey = ARRAY[
                  (SELECT attribute.attnum::SMALLINT
                   FROM pg_catalog.pg_attribute AS attribute
                   WHERE attribute.attrelid = 'public.jobhistory'::regclass
                     AND attribute.attname =
                         CASE parent.table_name
                             WHEN 'employee' THEN 'empno'
                             WHEN 'job' THEN 'jobcode'
                             ELSE 'deptcode'
                         END)
              ]::SMALLINT[]
              AND foreign_key.confkey = ARRAY[
                  (SELECT attribute.attnum::SMALLINT
                   FROM pg_catalog.pg_attribute AS attribute
                   WHERE attribute.attrelid =
                       pg_catalog.to_regclass('public.' || parent.table_name)
                     AND attribute.attname = parent.column_name)
              ]::SMALLINT[]
        )
    ) THEN
        RAISE EXCEPTION
            'Job History management requires restrictive Employee, Job, and Department foreign keys';
    END IF;

    IF pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_block_hard_delete()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_sync_hopedb_status()') IS NULL THEN
        RAISE EXCEPTION
            'Job History management requires the existing child, stamp, audit, hard-delete, and status-sync trigger functions';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('jobhistory_bu_check', 19, 'public.trg_check_children()', 0, ''),
            ('jobhistory_biu_stamp', 23, 'public.trg_set_stamp()', 0, ''),
            ('jobhistory_biu_sync_status', 23, 'public.trg_sync_hopedb_status()', 0, ''),
            ('jobhistory_bd_block', 11, 'public.trg_block_hard_delete()', 0, ''),
            ('jobhistory_bt_block', 34, 'public.trg_block_hard_delete()', 0, ''),
            ('jobhistory_aiu_audit', 21, 'public.trg_audit_log()', 3,
             '656d706e6f006a6f62636f6465006566666461746500')
        ) AS required_triggers(
            trigger_name, trigger_type, function_name, argument_count, argument_hex
        )
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.jobhistory'::regclass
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
                'Job History management requires enabled public.jobhistory.% using the existing trigger function',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;

    IF EXISTS (
        SELECT expected.code, expected.action
        FROM (VALUES
            ('JOBHISTORY_VIEW', 'VIEW_JOB_HISTORY'),
            ('JOBHISTORY_ADD', 'ADD_JOB_HISTORY'),
            ('JOBHISTORY_EDIT', 'EDIT_JOB_HISTORY'),
            ('JOBHISTORY_DELETE', 'DELETE_JOB_HISTORY')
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
            'Job History management requires the existing active HR Job History rights';
    END IF;

    SELECT string_agg(
        pg_catalog.format(
            'empno=%s effdate=%s jobcodes=%s',
            conflicts.empno,
            conflicts.effdate,
            conflicts.jobcodes
        ),
        E'\n'
        ORDER BY conflicts.empno, conflicts.effdate
    )
    INTO conflict_details
    FROM (
        SELECT history.empno,
               history.effdate,
               string_agg(history.jobcode, ', ' ORDER BY history.jobcode) AS jobcodes
        FROM public.jobhistory AS history
        WHERE history.status = 'Active'
          AND history.is_deleted = FALSE
        GROUP BY history.empno, history.effdate
        HAVING COUNT(*) > 1
    ) AS conflicts;

    IF conflict_details IS NOT NULL THEN
        RAISE EXCEPTION
            'Cannot enforce unique active Job History effective dates while conflicts exist'
            USING DETAIL = conflict_details,
                  HINT = 'Review the affected records with the data owner; preserve all rows and resolve approved active duplicates before retrying migration 043.';
    END IF;
END;
$preflight$;

CREATE UNIQUE INDEX uq_jobhistory_active_empno_effdate
    ON public.jobhistory (empno, effdate)
    WHERE is_deleted = FALSE;

COMMENT ON INDEX public.uq_jobhistory_active_empno_effdate IS
    'Allows at most one active lowercase professor Job History record per employee and effective date.';

CREATE FUNCTION public.manage_jobhistory(
    p_action TEXT,
    p_empno TEXT,
    p_original_jobcode TEXT,
    p_original_effdate DATE,
    p_jobcode TEXT,
    p_deptcode TEXT,
    p_effdate DATE,
    p_salary NUMERIC,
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
        OR p_empno IS NULL
        OR p_empno <> pg_catalog.btrim(p_empno)
        OR pg_catalog.btrim(p_empno) = ''
        OR pg_catalog.char_length(p_empno) > 5
        OR p_empno ~ '[[:cntrl:]]'
        OR p_actor_auth_user_id IS NULL
        OR (p_action IN ('ADD', 'EDIT') AND (
            p_jobcode IS NULL
            OR p_jobcode <> pg_catalog.btrim(p_jobcode)
            OR pg_catalog.btrim(p_jobcode) = ''
            OR pg_catalog.char_length(p_jobcode) > 5
            OR p_jobcode ~ '[[:cntrl:]]'
            OR p_deptcode IS NULL
            OR p_deptcode <> pg_catalog.btrim(p_deptcode)
            OR pg_catalog.btrim(p_deptcode) = ''
            OR pg_catalog.char_length(p_deptcode) > 5
            OR p_deptcode ~ '[[:cntrl:]]'
            OR p_effdate IS NULL
            OR p_salary IS NULL
            OR p_salary < 0
            OR p_salary > 99999999.99
            OR pg_catalog.scale(p_salary) > 2
        ))
        OR (p_action = 'ADD' AND (
            p_original_jobcode IS NOT NULL
            OR p_original_effdate IS NOT NULL
        ))
        OR (p_action IN ('EDIT', 'DELETE', 'RESTORE') AND (
            p_original_jobcode IS NULL
            OR p_original_jobcode <> pg_catalog.btrim(p_original_jobcode)
            OR pg_catalog.btrim(p_original_jobcode) = ''
            OR pg_catalog.char_length(p_original_jobcode) > 5
            OR p_original_jobcode ~ '[[:cntrl:]]'
            OR p_original_effdate IS NULL
        ))
        OR (p_action IN ('DELETE', 'RESTORE') AND (
            p_jobcode IS NOT NULL
            OR p_deptcode IS NOT NULL
            OR p_effdate IS NOT NULL
            OR p_salary IS NOT NULL
        )) THEN
        RAISE EXCEPTION 'Invalid Job History request'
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
        RAISE EXCEPTION 'The acting account is not eligible for this Job History change'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE' THEN
        IF actor_role NOT IN ('Admin', 'Superadmin') THEN
            RAISE EXCEPTION 'Only administrators can restore Job History'
                USING ERRCODE = '42501';
        END IF;
    ELSE
        IF p_action = 'ADD' THEN
            required_right_code := 'JOBHISTORY_ADD';
        ELSIF p_action = 'EDIT' THEN
            required_right_code := 'JOBHISTORY_EDIT';
        ELSE
            required_right_code := 'JOBHISTORY_DELETE';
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
            RAISE EXCEPTION 'The Job History action is unavailable in the active rights catalogue'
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
            RAISE EXCEPTION 'The acting User does not have the required Job History action right'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action IN ('ADD', 'EDIT') THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.employee
            WHERE empno = p_empno
              AND status = 'Active'
              AND is_deleted = FALSE
        ) OR NOT EXISTS (
            SELECT 1
            FROM public.job
            WHERE jobcode = p_jobcode
              AND status = 'Active'
              AND is_deleted = FALSE
        ) OR NOT EXISTS (
            SELECT 1
            FROM public.department
            WHERE deptcode = p_deptcode
              AND is_deleted = FALSE
        ) THEN
            RAISE EXCEPTION
                'Job History requires an active Employee, Job, and Department'
                USING ERRCODE = '23503';
        END IF;
    END IF;

    IF p_action = 'ADD' THEN
        INSERT INTO public.jobhistory (
            empno, jobcode, effdate, salary, deptcode
        )
        VALUES (
            p_empno, p_jobcode, p_effdate, p_salary, p_deptcode
        );
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSIF p_action = 'EDIT' THEN
        UPDATE public.jobhistory
        SET jobcode = p_jobcode,
            deptcode = p_deptcode,
            effdate = p_effdate,
            salary = p_salary
        WHERE empno = p_empno
          AND jobcode = p_original_jobcode
          AND effdate = p_original_effdate
          AND status = 'Active'
          AND is_deleted = FALSE;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.jobhistory
        SET is_deleted = TRUE
        WHERE empno = p_empno
          AND jobcode = p_original_jobcode
          AND effdate = p_original_effdate
          AND status = 'Active'
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.jobhistory
        SET is_deleted = FALSE
        WHERE empno = p_empno
          AND jobcode = p_original_jobcode
          AND effdate = p_original_effdate
          AND status = 'Inactive'
          AND is_deleted = TRUE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_jobhistory(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT, DATE, NUMERIC, UUID
) OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.manage_jobhistory(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT, DATE, NUMERIC, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_jobhistory(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT, DATE, NUMERIC, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_jobhistory(
    TEXT, TEXT, TEXT, DATE, TEXT, TEXT, DATE, NUMERIC, UUID
) IS
    'Performs actor-authorized Job History add/edit/soft-delete/restore operations through the existing lowercase professor schema stamp, audit, and hard-delete protections. Restore is Admin/Superadmin-only; callable only by service_role.';
