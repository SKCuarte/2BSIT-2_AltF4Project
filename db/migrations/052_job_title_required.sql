DO $preflight$
BEGIN
    IF pg_catalog.to_regclass('public.job') IS NULL
        OR pg_catalog.to_regprocedure(
            'public.manage_job(text,text,text,uuid)'
        ) IS NULL THEN
        RAISE EXCEPTION
            'Required Job titles need the existing Job CRUD schema and RPC';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.job'::regclass
          AND attribute.attname = 'jobdesc'
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
          AND pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
              = 'character varying(20)'
    ) THEN
        RAISE EXCEPTION
            'Required Job titles need public.job.jobdesc VARCHAR(20)';
    END IF;
END;
$preflight$;

CREATE OR REPLACE FUNCTION public.trg_require_job_title()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
    IF NEW.jobdesc IS NULL
        OR pg_catalog.btrim(NEW.jobdesc) = ''
        OR NEW.jobdesc ~ '^[[:space:]]*$' THEN
        RAISE EXCEPTION 'Job title is required'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS job_bi_require_title ON public.job;
CREATE TRIGGER job_bi_require_title
    BEFORE INSERT ON public.job
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_require_job_title();

DROP TRIGGER IF EXISTS job_bu_require_title ON public.job;
CREATE TRIGGER job_bu_require_title
    BEFORE UPDATE OF jobdesc ON public.job
    FOR EACH ROW
    EXECUTE FUNCTION public.trg_require_job_title();
