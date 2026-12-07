-- Restore the established active-Sales guard for Customer soft deletion.
-- Product soft deletion remains allowed with active child records.
DO $preflight$
DECLARE
    expected_column RECORD;
    expected_trigger RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.customer') IS NULL
        OR pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.product') IS NULL THEN
        RAISE EXCEPTION
            'Customer soft-delete correction requires public.customer, public.sales, and public.product';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('customer', 'custno', 'character varying(5)', TRUE),
            ('customer', 'is_deleted', 'boolean', TRUE),
            ('sales', 'custno', 'character varying(5)', FALSE),
            ('sales', 'is_deleted', 'boolean', TRUE),
            ('product', 'is_deleted', 'boolean', TRUE)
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
                'Customer soft-delete correction requires public.%.% to be % with the expected nullability',
                expected_column.table_name, expected_column.column_name,
                expected_column.formatted_type;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS function_info
        JOIN pg_catalog.pg_language AS language_info
          ON language_info.oid = function_info.prolang
        WHERE function_info.oid =
            pg_catalog.to_regprocedure('public.trg_check_children()')
          AND function_info.pronargs = 0
          AND function_info.prorettype = 'pg_catalog.trigger'::regtype
          AND language_info.lanname = 'plpgsql'
          AND function_info.prokind = 'f'
          AND function_info.proretset = FALSE
          AND function_info.proparallel = 'u'
          AND function_info.proleakproof = FALSE
          AND function_info.procost = 100::pg_catalog.float4
          AND function_info.prosupport = 0::pg_catalog.regproc
          AND function_info.provolatile = 'v'
          AND NOT function_info.proisstrict
          AND NOT function_info.prosecdef
          AND function_info.proconfig =
              ARRAY['search_path=pg_catalog, public']::TEXT[]
          AND pg_catalog.md5(pg_catalog.btrim(
                pg_catalog.regexp_replace(
                    function_info.prosrc, '[[:space:]]+', ' ', 'g'
                )
              )) = '64f7971084469e7da5bc0d0d61891611'
    ) THEN
        RAISE EXCEPTION
            'Customer soft-delete correction requires the unchanged Migration 030 trg_check_children() definition and expected function metadata';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('customer', 'customer_bu_check'),
            ('product', 'product_bu_check')
        ) AS required_triggers(table_name, trigger_name)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            JOIN pg_catalog.pg_class AS table_info
              ON table_info.oid = trigger_info.tgrelid
            JOIN pg_catalog.pg_namespace AS table_schema
              ON table_schema.oid = table_info.relnamespace
            WHERE table_schema.nspname = 'public'
              AND table_info.relname = expected_trigger.table_name
              AND trigger_info.tgname = expected_trigger.trigger_name
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgtype = 19
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_check_children()')
              AND trigger_info.tgnargs = 0
              AND pg_catalog.encode(trigger_info.tgargs, 'hex') = ''
              AND trigger_info.tgqual IS NULL
        ) THEN
            RAISE EXCEPTION
                'Customer soft-delete correction requires enabled public.%.% bound to trg_check_children()',
                expected_trigger.table_name, expected_trigger.trigger_name;
        END IF;
    END LOOP;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.trg_check_children()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_n INTEGER := 0;
BEGIN
    IF NOT (NEW.is_deleted AND NOT OLD.is_deleted) THEN
        RETURN NEW;
    END IF;

    CASE TG_TABLE_NAME
        WHEN 'employee' THEN
            SELECT COUNT(*) INTO v_n
            FROM (
                SELECT 1 FROM public.jobhistory
                WHERE empno = OLD.empno AND NOT is_deleted
                UNION ALL
                SELECT 1 FROM public.sales
                WHERE empno = OLD.empno AND NOT is_deleted
            ) c;

        WHEN 'department' THEN
            SELECT COUNT(*) INTO v_n
            FROM public.jobhistory
            WHERE deptcode = OLD.deptcode AND NOT is_deleted;

        WHEN 'job' THEN
            SELECT COUNT(*) INTO v_n
            FROM public.jobhistory
            WHERE jobcode = OLD.jobcode AND NOT is_deleted;

        WHEN 'customer' THEN
            SELECT COUNT(*) INTO v_n
            FROM public.sales
            WHERE custno = OLD.custno AND NOT is_deleted;

        WHEN 'sales' THEN
            SELECT COUNT(*) INTO v_n
            FROM (
                SELECT 1 FROM public.salesdetail
                WHERE transno = OLD.transno AND NOT is_deleted
                UNION ALL
                SELECT 1 FROM public.payment
                WHERE transno = OLD.transno AND NOT is_deleted
            ) c;

        WHEN 'product' THEN
            NULL;

        ELSE
            NULL;
    END CASE;

    IF v_n > 0 THEN
        RAISE EXCEPTION
            'Cannot delete % row: % active related record(s) still exist.',
            TG_TABLE_NAME, v_n;
    END IF;

    RETURN NEW;
END;
$function$;
