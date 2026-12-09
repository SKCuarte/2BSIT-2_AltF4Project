DO $preflight$
BEGIN
    IF pg_catalog.to_regclass('public.employee') IS NULL
        OR pg_catalog.to_regclass('public.department') IS NULL
        OR pg_catalog.to_regclass('public.job') IS NULL
        OR pg_catalog.to_regclass('public.jobhistory') IS NULL THEN
        RAISE EXCEPTION
            'Lowercase HR table access requires public.employee, public.department, public.job, and public.jobhistory';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM pg_catalog.pg_roles
        WHERE rolname IN ('anon', 'authenticated', 'service_role')
    ) <> 3 THEN
        RAISE EXCEPTION
            'Lowercase HR table access requires anon, authenticated, and service_role roles';
    END IF;
END;
$preflight$;

ALTER TABLE public.employee ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobhistory ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE
    public.employee,
    public.department,
    public.job,
    public.jobhistory
FROM PUBLIC, anon, authenticated;

GRANT ALL PRIVILEGES ON TABLE
    public.employee,
    public.department,
    public.job,
    public.jobhistory
TO service_role;
