BEGIN;

DO $verification$
DECLARE
    app_user_id_type TEXT;
    expected_trigger RECORD;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.job'::regclass
          AND attribute.attname = 'jobcode'
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
          AND pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
              = 'character varying(5)'
          AND attribute.attnotnull
    ) THEN
        RAISE EXCEPTION
            'public.job.jobcode must remain VARCHAR(5) NOT NULL';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.jobhistory'::regclass
          AND attribute.attname = 'jobcode'
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
          AND pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
              = 'character varying(5)'
          AND attribute.attnotnull
    ) THEN
        RAISE EXCEPTION
            'public.jobhistory.jobcode must remain VARCHAR(5) NOT NULL';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS foreign_key
        WHERE foreign_key.conrelid = 'public.jobhistory'::regclass
          AND foreign_key.confrelid = 'public.job'::regclass
          AND foreign_key.contype = 'f'
          AND foreign_key.conkey = ARRAY[
              (SELECT attnum FROM pg_catalog.pg_attribute
               WHERE attrelid = 'public.jobhistory'::regclass
                 AND attname = 'jobcode')
          ]
    ) THEN
        RAISE EXCEPTION
            'public.jobhistory.jobcode must reference public.job.jobcode';
    END IF;

    app_user_id_type := 'uuid';

    IF NOT has_function_privilege(
        'service_role',
        pg_catalog.format(
            'public.manage_job(text,text,text,%s)',
            app_user_id_type
        ),
        'EXECUTE'
    ) OR has_function_privilege(
        'anon',
        pg_catalog.format(
            'public.manage_job(text,text,text,%s)',
            app_user_id_type
        ),
        'EXECUTE'
    ) OR has_function_privilege(
        'authenticated',
        pg_catalog.format(
            'public.manage_job(text,text,text,%s)',
            app_user_id_type
        ),
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION
            'Job CRUD RPC must be callable only by service_role';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('job_bi_require_title', 'public.trg_require_job_title()'),
            ('job_bu_require_title', 'public.trg_require_job_title()'),
            ('job_bu_check', 'public.trg_check_children()'),
            ('job_biu_stamp', 'public.trg_set_stamp()'),
            ('job_biu_sync_status', 'public.trg_sync_hopedb_status()'),
            ('job_bd_block', 'public.trg_block_hard_delete()'),
            ('job_bt_block', 'public.trg_block_hard_delete()'),
            ('job_aiu_audit', 'public.trg_audit_log()')
        ) AS required(trigger_name, function_name)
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
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure(expected_trigger.function_name)
        ) THEN
            RAISE EXCEPTION
                'Verified public.job trigger % must remain enabled',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;
END;
$verification$;

DO $required_title$
DECLARE
    rejected_blank_title BOOLEAN := FALSE;
BEGIN
    BEGIN
        INSERT INTO public.job (jobcode, jobdesc)
        VALUES ('QA001', '   ');
    EXCEPTION
        WHEN SQLSTATE '23514' THEN
            rejected_blank_title := TRUE;
    END;

    IF NOT rejected_blank_title THEN
        RAISE EXCEPTION
            'The Job table must reject blank titles on insert';
    END IF;

    INSERT INTO public.job (jobcode, jobdesc)
    VALUES ('QA001', 'QA Job');

    rejected_blank_title := FALSE;
    BEGIN
        UPDATE public.job
        SET jobdesc = '   '
        WHERE jobcode = 'QA001';
    EXCEPTION
        WHEN SQLSTATE '23514' THEN
            rejected_blank_title := TRUE;
    END;

    IF NOT rejected_blank_title THEN
        RAISE EXCEPTION
            'The Job table must reject blank titles on update';
    END IF;
END;
$required_title$;

ROLLBACK;
