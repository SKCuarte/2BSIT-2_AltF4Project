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
