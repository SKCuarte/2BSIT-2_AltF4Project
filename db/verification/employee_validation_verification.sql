BEGIN;

DO $verification$
DECLARE
    rejected BOOLEAN;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('QA001', 'QA002', 'QA003')
    ) THEN
        RAISE EXCEPTION 'Reserved Employee QA IDs are already in use';
    END IF;

    INSERT INTO public."EMPLOYEE" (
        employee_id, first_name, last_name, gender, birth_date, hire_date,
        sep_date, status, stamp
    )
    VALUES
        (
            'QA001', repeat('A', 15), repeat('B', 15), 'F',
            NULL, DATE '2020-01-01', DATE '2020-01-01', 'Active',
            'CREATED employee_qa 2026-12-08 9:00 AM'
        ),
        (
            'QA002', 'Max', 'Boundary', 'M',
            DATE '1990-01-01', DATE '2021-01-01', NULL, 'Inactive',
            'CREATED employee_qa 2026-12-08 9:00 AM'
        );

    IF NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'QA001'
          AND char_length(first_name) = 15
          AND char_length(last_name) = 15
          AND gender = 'F'
          AND birth_date IS NULL
          AND hire_date = DATE '2020-01-01'
          AND sep_date = hire_date
          AND status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'QA002'
          AND gender = 'M'
          AND sep_date IS NULL
          AND status = 'Inactive'
    ) THEN
        RAISE EXCEPTION 'Valid Employee boundary values or independent status/date values were not preserved';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, hire_date, stamp
        )
        VALUES ('QA001', DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN unique_violation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Duplicate Employee IDs must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, hire_date, stamp
        )
        VALUES ('QA003X', DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN string_data_right_truncation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Employee IDs longer than five characters must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, first_name, hire_date, stamp
        )
        VALUES ('QA003', repeat('A', 16), DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN string_data_right_truncation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'First names longer than fifteen characters must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, last_name, hire_date, stamp
        )
        VALUES ('QA003', repeat('B', 16), DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN string_data_right_truncation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Last names longer than fifteen characters must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, gender, hire_date, stamp
        )
        VALUES ('QA003', 'X', DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN check_violation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Unsupported Employee gender values must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, status, hire_date, stamp
        )
        VALUES ('QA003', 'Deleted', DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN check_violation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Unsupported Employee status values must be rejected';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, hire_date, stamp
        )
        VALUES ('QA003', NULL, 'CREATED employee_qa');
    EXCEPTION
        WHEN not_null_violation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Employee hire dates must be required';
    END IF;

    rejected := FALSE;
    BEGIN
        INSERT INTO public."EMPLOYEE" (
            employee_id, hire_date, sep_date, stamp
        )
        VALUES ('QA003', DATE '2020-01-02', DATE '2020-01-01', 'CREATED employee_qa');
    EXCEPTION
        WHEN check_violation THEN rejected := TRUE;
    END;
    IF NOT rejected THEN
        RAISE EXCEPTION 'Separation dates before hire dates must be rejected';
    END IF;

    UPDATE public."EMPLOYEE"
    SET sep_date = DATE '2021-02-01'
    WHERE employee_id = 'QA002';

    IF NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'QA002'
          AND sep_date = DATE '2021-02-01'
          AND status = 'Inactive'
    ) THEN
        RAISE EXCEPTION 'Updating sep_date must not implicitly change Employee status';
    END IF;
END;
$verification$;

ROLLBACK;
