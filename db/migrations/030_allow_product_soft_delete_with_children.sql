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
            NULL;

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

COMMENT ON FUNCTION public.trg_check_children() IS
    'Product soft deletion is allowed even when active Price History or Sales Detail records exist; those child records remain unchanged.';
