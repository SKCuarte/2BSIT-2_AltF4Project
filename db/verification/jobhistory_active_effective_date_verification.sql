BEGIN;

DO $verification$
DECLARE
    active_duplicate_rejected BOOLEAN := FALSE;
    inactive_primary_key_rejected BOOLEAN := FALSE;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('V-001', 'V-002', 'V-003')
    ) THEN
        RAISE EXCEPTION 'Verification employee IDs V-001 through V-003 are already in use';
    END IF;

    INSERT INTO public."EMPLOYEE" (
        employee_id,
        first_name,
        last_name,
        hire_date,
        status,
        stamp
    )
    VALUES
        ('V-001', 'Verify', 'One', DATE '2020-01-01', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
        ('V-002', 'Verify', 'Two', DATE '2020-01-01', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
        ('V-003', 'Verify', 'Three', DATE '2020-01-01', 'Active', 'CREATED verify 2026-01-01 9:00 AM');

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
        ('V-001', 'J-001', DATE '2030-01-01', 50000.00, 'D-001', 'Active', 'CREATED verify 2026-01-01 9:00 AM'),
        ('V-003', 'J-001', DATE '2031-01-01', 50000.00, 'D-001', 'Inactive', 'CREATED verify 2026-01-01 9:00 AM'),
        ('V-003', 'J-001', DATE '2032-01-01', 50000.00, 'D-001', 'Inactive', 'CREATED verify 2026-01-01 9:00 AM');

    BEGIN
        INSERT INTO public."JOBHISTORY" (
            employee_id,
            job_id,
            effective_date,
            salary,
            department_id,
            status,
            stamp
        )
        VALUES (
            'V-001',
            'J-002',
            DATE '2030-01-01',
            55000.00,
            'D-002',
            'Active',
            'CREATED verify 2026-01-01 9:00 AM'
        );
    EXCEPTION
        WHEN unique_violation THEN
            active_duplicate_rejected := TRUE;
    END;

    IF NOT active_duplicate_rejected THEN
        RAISE EXCEPTION 'A second active job-history row for the same employee and effective date was accepted';
    END IF;

    INSERT INTO public."JOBHISTORY" (
        employee_id,
        job_id,
        effective_date,
        salary,
        department_id,
        status,
        stamp
    )
    VALUES (
        'V-002',
        'J-002',
        DATE '2030-01-01',
        55000.00,
        'D-002',
        'Active',
        'CREATED verify 2026-01-01 9:00 AM'
    );

    INSERT INTO public."JOBHISTORY" (
        employee_id,
        job_id,
        effective_date,
        salary,
        department_id,
        status,
        stamp
    )
    VALUES (
        'V-003',
        'J-002',
        DATE '2031-01-01',
        55000.00,
        'D-002',
        'Active',
        'CREATED verify 2026-01-01 9:00 AM'
    );

    IF NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'V-002'
          AND effective_date = DATE '2030-01-01'
          AND status = 'Active'
    ) THEN
        RAISE EXCEPTION 'Different employees must be allowed active assignments on the same effective date';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'V-003'
          AND job_id = 'J-001'
          AND effective_date = DATE '2031-01-01'
          AND status = 'Inactive'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'V-003'
          AND job_id = 'J-002'
          AND effective_date = DATE '2031-01-01'
          AND status = 'Active'
    ) THEN
        RAISE EXCEPTION 'An active row may reuse an inactive row date with a different job while preserving the inactive row';
    END IF;

    BEGIN
        INSERT INTO public."JOBHISTORY" (
            employee_id,
            job_id,
            effective_date,
            salary,
            department_id,
            status,
            stamp
        )
        VALUES (
            'V-003',
            'J-001',
            DATE '2032-01-01',
            51000.00,
            'D-001',
            'Active',
            'CREATED verify 2026-01-01 9:00 AM'
        );
    EXCEPTION
        WHEN unique_violation THEN
            inactive_primary_key_rejected := TRUE;
    END;

    IF NOT inactive_primary_key_rejected THEN
        RAISE EXCEPTION 'The existing primary key must reject a duplicate employee/job/effective-date tuple even when the existing row is inactive';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'V-003'
          AND job_id = 'J-001'
          AND effective_date = DATE '2032-01-01'
          AND status = 'Inactive'
    ) THEN
        RAISE EXCEPTION 'The inactive row must remain unchanged after the rejected primary-key duplicate';
    END IF;
END;
$verification$;

ROLLBACK;
