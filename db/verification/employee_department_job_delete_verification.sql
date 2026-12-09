-- Run after all migrations in a disposable local/test database with the
-- documented auth.users stub. The transaction rolls all fixtures back.
BEGIN;

DO $verification$
DECLARE
    user_role_id BIGINT;
    auth_fixture_count INTEGER;
    delete_blocked BOOLEAN;
    linked_auth_user_id UUID := '00000000-0000-4000-8000-000000000001';
    null_link_auth_user_id UUID := '00000000-0000-4000-8000-000000000002';
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public."DEPARTMENT"
        WHERE department_id = 'D-137'
    ) OR EXISTS (
        SELECT 1
        FROM public."JOB"
        WHERE job_id = 'J-137'
    ) OR EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('E-137', 'E-138', 'E-139')
    ) OR EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id IN ('E-137', 'E-138', 'E-139')
           OR job_id = 'J-137'
           OR department_id = 'D-137'
    ) OR EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = 'T-137'
           OR employee_id IN ('E-137', 'E-138', 'E-139')
    ) OR EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id IN (linked_auth_user_id, null_link_auth_user_id)
           OR email IN ('verify.user@example.invalid', 'verify.admin@example.invalid')
           OR employee_id IN ('E-137', 'E-138', 'E-139')
    ) THEN
        RAISE EXCEPTION 'Employee/department/job delete verification fixtures are already in use';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."JOBHISTORY"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."EMPLOYEE"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'JOBHISTORY -> EMPLOYEE must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."SALES"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."EMPLOYEE"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'SALES -> EMPLOYEE must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."JOBHISTORY"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."DEPARTMENT"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'JOBHISTORY -> DEPARTMENT must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."JOBHISTORY"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."JOB"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'JOBHISTORY -> JOB must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.app_user'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."EMPLOYEE"'::REGCLASS
          AND confdeltype = 'n'
    ) THEN
        RAISE EXCEPTION 'app_user -> EMPLOYEE must retain its ON DELETE SET NULL behavior';
    END IF;

    SELECT COUNT(*)
    INTO auth_fixture_count
    FROM auth.users
    WHERE (id, email) IN (
        (linked_auth_user_id, 'verify.user@example.invalid'),
        (null_link_auth_user_id, 'verify.admin@example.invalid')
    );

    IF auth_fixture_count <> 2 THEN
        RAISE EXCEPTION 'Employee-delete verification requires the documented auth.users test identities';
    END IF;

    SELECT id
    INTO user_role_id
    FROM public.role
    WHERE name = 'User'
      AND status = 'Active';

    IF user_role_id IS NULL THEN
        RAISE EXCEPTION 'An active User role is required for employee-delete verification';
    END IF;

    INSERT INTO public."DEPARTMENT" (
        department_id, department_name, status, stamp
    )
    VALUES ('D-137', 'Delete Verify', 'Active', 'VERIFICATION parent');

    INSERT INTO public."JOB" (
        job_id, job_title, status, stamp
    )
    VALUES ('J-137', 'Delete Verify', 'Active', 'VERIFICATION parent');

    INSERT INTO public."EMPLOYEE" (
        employee_id, first_name, last_name, hire_date, status, stamp
    )
    VALUES
        ('E-137', 'Delete', 'History', DATE '2020-01-01', 'Active', 'VERIFICATION parent'),
        ('E-138', 'Delete', 'Sales', DATE '2020-01-01', 'Active', 'VERIFICATION parent'),
        ('E-139', 'Delete', 'AuthLink', DATE '2020-01-01', 'Active', 'VERIFICATION parent');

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
        'E-137',
        'J-137',
        DATE '2020-01-01',
        45000.00,
        'D-137',
        'Inactive',
        'VERIFICATION inactive history'
    );

    INSERT INTO public."SALES" (
        sale_id, sale_date, employee_id, status, stamp
    )
    VALUES (
        'T-137',
        DATE '2020-01-01',
        'E-138',
        'Inactive',
        'VERIFICATION inactive sale'
    );

    INSERT INTO public.app_user (
        first_name, last_name, email, role_id, auth_user_id, employee_id
    )
    VALUES (
        'Employee', 'Link', 'verify.user@example.invalid',
        user_role_id, linked_auth_user_id, 'E-137'
    ), (
        'Optional', 'Link', 'verify.admin@example.invalid',
        user_role_id, null_link_auth_user_id, 'E-139'
    );

    UPDATE public."EMPLOYEE"
    SET status = 'Inactive'
    WHERE employee_id IN ('E-137', 'E-138', 'E-139');

    UPDATE public."DEPARTMENT"
    SET status = 'Inactive'
    WHERE department_id = 'D-137';

    UPDATE public."JOB"
    SET status = 'Inactive'
    WHERE job_id = 'J-137';

    IF NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'E-137'
          AND job_id = 'J-137'
          AND effective_date = DATE '2020-01-01'
          AND salary = 45000.00
          AND department_id = 'D-137'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION inactive history'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = 'T-137'
          AND sale_date = DATE '2020-01-01'
          AND customer_id IS NULL
          AND employee_id = 'E-138'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION inactive sale'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id = linked_auth_user_id
          AND employee_id = 'E-137'
          AND status = 'Active'
          AND stamp LIKE 'CREATED system %'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id = null_link_auth_user_id
          AND employee_id = 'E-139'
          AND status = 'Active'
          AND stamp LIKE 'CREATED system %'
    ) THEN
        RAISE EXCEPTION 'Changing parent status must not delete or alter child records';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."EMPLOYEE" WHERE employee_id = 'E-137';
    EXCEPTION
        WHEN foreign_key_violation OR restrict_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked THEN
        RAISE EXCEPTION 'An employee referenced by inactive JOBHISTORY must not be physically deleted';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."EMPLOYEE" WHERE employee_id = 'E-138';
    EXCEPTION
        WHEN foreign_key_violation OR restrict_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked THEN
        RAISE EXCEPTION 'An employee referenced by an inactive SALES row must not be physically deleted';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."DEPARTMENT" WHERE department_id = 'D-137';
    EXCEPTION
        WHEN foreign_key_violation OR restrict_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked THEN
        RAISE EXCEPTION 'A department referenced by inactive JOBHISTORY must not be physically deleted';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."JOB" WHERE job_id = 'J-137';
    EXCEPTION
        WHEN foreign_key_violation OR restrict_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked THEN
        RAISE EXCEPTION 'A job referenced by inactive JOBHISTORY must not be physically deleted';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'E-137'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION parent'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'E-138'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION parent'
    ) THEN
        RAISE EXCEPTION 'Blocked employee deletes must preserve parent records and stamps';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id = linked_auth_user_id
          AND employee_id = 'E-137'
          AND status = 'Active'
          AND stamp LIKE 'CREATED system %'
    ) THEN
        RAISE EXCEPTION 'A blocked employee delete must preserve its optional app_user link';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'E-137'
          AND job_id = 'J-137'
          AND effective_date = DATE '2020-01-01'
          AND salary = 45000.00
          AND department_id = 'D-137'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION inactive history'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = 'T-137'
          AND sale_date = DATE '2020-01-01'
          AND customer_id IS NULL
          AND employee_id = 'E-138'
          AND status = 'Inactive'
          AND stamp = 'VERIFICATION inactive sale'
    ) THEN
        RAISE EXCEPTION 'Blocked deletes must preserve inactive JOBHISTORY and SALES records';
    END IF;

    DELETE FROM public."EMPLOYEE" WHERE employee_id = 'E-139';

    IF EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'E-139'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.app_user
        WHERE auth_user_id = null_link_auth_user_id
          AND employee_id IS NULL
          AND status = 'Active'
          AND stamp LIKE 'CREATED system %'
    ) THEN
        RAISE EXCEPTION 'Deleting an employee with only an app_user link must set employee_id to NULL and preserve the account';
    END IF;
END;
$verification$;

ROLLBACK;
