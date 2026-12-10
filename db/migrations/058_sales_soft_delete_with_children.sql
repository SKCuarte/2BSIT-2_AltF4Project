-- Permit Sales soft-delete and restore while retaining linked history.
DO $preflight$
BEGIN
    IF pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.salesdetail') IS NULL
        OR pg_catalog.to_regclass('public.payment') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL THEN
        RAISE EXCEPTION
            'Sales soft-delete requires the existing lowercase Sales schema and child guard';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.sales'::REGCLASS
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_check_children()')
    ) THEN
        RAISE EXCEPTION
            'Sales soft-delete requires the existing Sales child-guard trigger';
    END IF;
END;
$preflight$;

DO $sales_actor_id_types$
DECLARE
    target RECORD;
    function_id REGPROCEDURE;
    definition TEXT;
    corrected_definition TEXT;
BEGIN
    -- app_user.id is BIGINT; only rewrite these exact, verified local declarations.
    FOR target IN
        SELECT *
        FROM (VALUES
            (
                'public.create_sales_header(date,text,text,uuid)',
                'v_app_user_id UUID;',
                'v_app_user_id BIGINT;'
            ),
            (
                'public.manage_sales_header(text,text,date,text,text,uuid)',
                'actor_id UUID;',
                'actor_id BIGINT;'
            ),
            (
                'public.manage_sales_detail(text,text,text,text,numeric,uuid)',
                'actor_id UUID;',
                'actor_id BIGINT;'
            ),
            (
                'public.restore_sales_header(text,uuid)',
                'actor_id UUID;',
                'actor_id BIGINT;'
            ),
            (
                'public.restore_sales_detail(text,text,uuid)',
                'actor_id UUID;',
                'actor_id BIGINT;'
            )
        ) AS targets(signature, old_declaration, new_declaration)
    LOOP
        function_id := pg_catalog.to_regprocedure(target.signature);
        IF function_id IS NULL THEN
            RAISE EXCEPTION
                'Sales actor type correction requires function %',
                target.signature;
        END IF;

        definition := pg_catalog.pg_get_functiondef(function_id);
        IF pg_catalog.strpos(definition, target.old_declaration) = 0
           OR pg_catalog.strpos(definition, target.new_declaration) > 0 THEN
            RAISE EXCEPTION
                'Sales actor type correction found an unexpected definition for %',
                target.signature;
        END IF;

        corrected_definition := pg_catalog.replace(
            definition,
            target.old_declaration,
            target.new_declaration
        );
        EXECUTE corrected_definition;
    END LOOP;
END;
$sales_actor_id_types$;

CREATE OR REPLACE FUNCTION public.trg_check_children()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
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
            NULL;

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

COMMENT ON FUNCTION public.trg_check_children() IS
    'Prevents deactivation of employees, departments, jobs, or customers with active dependents. Sales may be deactivated with active details or payments; linked history is preserved.';
