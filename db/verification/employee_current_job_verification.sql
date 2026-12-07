BEGIN;

INSERT INTO public."JOBHISTORY" (
    employee_id,
    job_id,
    effective_date,
    salary,
    department_id,
    status,
    stamp
)
VALUES
    ('E-001', 'J-004', DATE '2024-01-01', 60000.00, 'D-001', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
    ('E-001', 'J-001', DATE '2024-02-01', 61000.00, 'D-004', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
    ('E-001', 'J-001', DATE '2024-03-01', 62000.00, 'D-001', 'Inactive', 'CREATED verify 2026-01-01 9:00 AM'),
    ('E-001', 'J-001', DATE '2027-01-01', 70000.00, 'D-001', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
    ('E-001', 'J-002', DATE '2027-01-01', 71000.00, 'D-002', 'Active', 'CREATED verify 2026-01-01 9:00 AM');

DO $verification$
DECLARE
    result_row RECORD;
BEGIN
    SELECT *
    INTO result_row
    FROM public.employee_current_job(DATE '2022-12-31')
    WHERE employee_id = 'E-001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'E-001 should be included as of 2022-12-31';
    END IF;

    IF result_row.employee_name IS DISTINCT FROM 'Maria Santos'
       OR result_row.job_title IS DISTINCT FROM 'Software Engineer'
       OR result_row.department_name IS DISTINCT FROM 'Engineering'
       OR result_row.effective_date IS DISTINCT FROM DATE '2020-03-01' THEN
        RAISE EXCEPTION 'As-of 2022-12-31 should return E-001 assignment effective 2020-03-01';
    END IF;

    SELECT *
    INTO result_row
    FROM public.employee_current_job(DATE '2023-01-01')
    WHERE employee_id = 'E-001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'E-001 should be included as of 2023-01-01';
    END IF;

    IF result_row.effective_date IS DISTINCT FROM DATE '2023-01-01' THEN
        RAISE EXCEPTION 'An assignment effective on the requested date should be eligible';
    END IF;

    SELECT *
    INTO result_row
    FROM public.employee_current_job(DATE '2026-12-08')
    WHERE employee_id = 'E-001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'E-001 should be included as of 2026-12-08';
    END IF;

    IF result_row.job_title IS DISTINCT FROM 'Software Engineer'
       OR result_row.department_name IS DISTINCT FROM 'Engineering'
       OR result_row.effective_date IS DISTINCT FROM DATE '2023-01-01' THEN
        RAISE EXCEPTION 'Future, inactive, or inactive-catalogue history must not replace the latest eligible assignment';
    END IF;

    SELECT *
    INTO result_row
    FROM public.employee_current_job(DATE '2027-01-01')
    WHERE employee_id = 'E-001';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'E-001 should be included as of 2027-01-01';
    END IF;

    IF result_row.effective_date IS DISTINCT FROM DATE '2027-01-01'
       OR result_row.job_title IS DISTINCT FROM 'Software Engineer'
       OR result_row.department_name IS DISTINCT FROM 'Engineering' THEN
        RAISE EXCEPTION 'A future assignment should be eligible on its effective date, with ties resolved deterministically';
    END IF;

    SELECT *
    INTO result_row
    FROM public.employee_current_job(DATE '2026-12-08')
    WHERE employee_id = 'E-003';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Active employee E-003 without job history should be returned';
    END IF;

    IF result_row.employee_name IS DISTINCT FROM 'Ana Cruz'
       OR result_row.job_title IS NOT NULL
       OR result_row.department_name IS NOT NULL
       OR result_row.effective_date IS NOT NULL THEN
        RAISE EXCEPTION 'An active employee without eligible history must be returned with NULL assignment fields';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.employee_current_job(DATE '2026-12-08')
        WHERE employee_id = 'E-004'
    ) THEN
        RAISE EXCEPTION 'An inactive employee must not be returned';
    END IF;

    IF has_function_privilege('anon', 'public.employee_current_job(date)', 'EXECUTE')
       OR has_function_privilege('authenticated', 'public.employee_current_job(date)', 'EXECUTE')
       OR NOT has_function_privilege('service_role', 'public.employee_current_job(date)', 'EXECUTE') THEN
        RAISE EXCEPTION 'The current-job function must be executable only by service_role';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee_current_job()
        WHERE employee_id = 'E-001'
          AND job_title IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'The function default date should return current assignments';
    END IF;
END;
$verification$;

ROLLBACK;
