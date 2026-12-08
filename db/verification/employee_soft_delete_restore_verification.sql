-- CI-only runtime verification for the ephemeral hope_test_development database.
-- All application and child-record fixtures are rolled back at the end.
BEGIN;

DO $database_guard$
BEGIN
    IF current_database() <> 'hope_test_development' THEN
        RAISE EXCEPTION
            'Employee transition verification is restricted to hope_test_development';
    END IF;
END;
$database_guard$;

DO $function_privileges$
DECLARE
    transition_function REGPROCEDURE :=
        'public.manage_employee_transition(text,text,uuid)'::REGPROCEDURE;
BEGIN
    IF NOT has_function_privilege('service_role', transition_function, 'EXECUTE')
       OR has_function_privilege('authenticated', transition_function, 'EXECUTE')
       OR has_function_privilege('anon', transition_function, 'EXECUTE') THEN
        RAISE EXCEPTION
            'Employee transition RPC must be executable only by service_role';
    END IF;
END;
$function_privileges$;

DO $auth_fixture_guard$
DECLARE
    fixture_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO fixture_count
    FROM (VALUES
        ('00000000-0000-4000-8000-000000000021', 'verify.employee.user@example.invalid'),
        ('00000000-0000-4000-8000-000000000022', 'verify.employee.no-right@example.invalid'),
        ('00000000-0000-4000-8000-000000000023', 'verify.employee.admin@example.invalid'),
        ('00000000-0000-4000-8000-000000000024', 'verify.employee.superadmin@example.invalid')
    ) AS fixture(auth_user_id, email)
    JOIN auth.users AS existing_user
      ON existing_user.id = fixture.auth_user_id::UUID
     AND lower(existing_user.email) = lower(fixture.email);

    IF fixture_count <> 4 THEN
        RAISE EXCEPTION
            'Expected 4 pre-seeded Employee Auth fixtures, found %',
            fixture_count;
    END IF;
END;
$auth_fixture_guard$;

INSERT INTO public.app_user (
    first_name,
    last_name,
    email,
    role_id,
    auth_user_id,
    approval_status,
    status,
    is_blocked,
    email_verified_at
)
SELECT fixture.first_name,
       fixture.last_name,
       fixture.email,
       account_role.id,
       fixture.auth_user_id::UUID,
       'Approved',
       'Active',
       FALSE,
       auth_user.email_confirmed_at
FROM (VALUES
    ('Employee', 'User', 'verify.employee.user@example.invalid', 'User', '00000000-0000-4000-8000-000000000021'),
    ('Employee', 'NoRight', 'verify.employee.no-right@example.invalid', 'User', '00000000-0000-4000-8000-000000000022'),
    ('Employee', 'Admin', 'verify.employee.admin@example.invalid', 'Admin', '00000000-0000-4000-8000-000000000023'),
    ('Employee', 'Superadmin', 'verify.employee.superadmin@example.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000024')
) AS fixture(first_name, last_name, email, role_name, auth_user_id)
JOIN public.role AS account_role
  ON account_role.name = fixture.role_name
 AND account_role.status = 'Active'
JOIN auth.users AS auth_user
  ON auth_user.id = fixture.auth_user_id::UUID
 AND lower(auth_user.email) = lower(fixture.email);

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT
     FROM public.app_user
     WHERE email = 'verify.employee.superadmin@example.invalid'),
    TRUE
);
INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, permission.id, grantor.id
FROM public.app_user AS target
JOIN public.rights AS permission
  ON permission.code = 'EMPLOYEE_DELETE'
 AND permission.status = 'Active'
JOIN public.module AS module
  ON module.id = permission.module_id
 AND module.code = 'HR'
 AND module.status = 'Active'
JOIN public.app_user AS grantor
  ON grantor.email = 'verify.employee.superadmin@example.invalid'
WHERE target.email = 'verify.employee.user@example.invalid';

INSERT INTO public.employee (
    empno, firstname, lastname, gender, hiredate, sepdate, status, is_deleted
) VALUES
    ('E901', 'Soft', 'Delete', 'F', DATE '2020-01-02', DATE '2024-06-30', 'Active', FALSE),
    ('E902', 'No', 'Permission', 'M', DATE '2020-01-02', NULL, 'Active', FALSE),
    ('E903', 'Active', 'Children', 'F', DATE '2020-01-02', NULL, 'Active', FALSE),
    ('E904', 'Status', 'Only', 'F', DATE '2020-01-02', NULL, 'Inactive', FALSE),
    ('E905', 'Flag', 'Only', 'M', DATE '2020-01-02', DATE '2023-02-03', 'Active', TRUE),
    ('E906', 'Superadmin', 'Restore', 'M', DATE '2019-03-04', DATE '2022-05-06', 'Active', FALSE);

INSERT INTO public.job (jobcode, jobdesc)
VALUES ('J901', 'Soft delete verify'), ('J903', 'Active child verify');

INSERT INTO public.jobhistory (empno, jobcode, effdate, salary, is_deleted)
VALUES
    ('E901', 'J901', DATE '2021-01-01', 1000.00, TRUE),
    ('E903', 'J903', DATE '2021-01-01', 1000.00, FALSE);

INSERT INTO public.sales (transno, salesdate, empno, is_deleted)
VALUES
    ('S901', DATE '2021-01-02', 'E901', TRUE),
    ('S903', DATE '2021-01-02', 'E903', FALSE);

SET LOCAL ROLE service_role;

DO $delete_transitions$
DECLARE
    denied BOOLEAN;
BEGIN
    denied := FALSE;
    BEGIN
        PERFORM public.manage_employee_transition(
            'DELETE', 'E902', UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without EMPLOYEE_DELETE unexpectedly deleted an Employee';
    END IF;

    IF NOT public.manage_employee_transition(
        'DELETE', 'E901', UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'A User with EMPLOYEE_DELETE could not delete an Employee';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_employee_transition(
            'RESTORE', 'E901', UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User with EMPLOYEE_DELETE unexpectedly restored an Employee';
    END IF;
END;
$delete_transitions$;

RESET ROLE;

DO $delete_assertions$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E901' AND status = 'Inactive' AND is_deleted = TRUE
          AND hiredate = DATE '2020-01-02' AND sepdate = DATE '2024-06-30'
          AND stamp LIKE 'DELETE verify.employee.user@example.invalid %'
    ) THEN
        RAISE EXCEPTION
            'User delete did not soft-delete the Employee or preserve its dates and actor stamp';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901' AND jobcode = 'J901'
          AND effdate = DATE '2021-01-01' AND is_deleted = TRUE
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'S901' AND empno = 'E901' AND is_deleted = TRUE
    ) THEN
        RAISE EXCEPTION 'Employee deletion changed related Job History or Sales records';
    END IF;
END;
$delete_assertions$;

SET LOCAL ROLE service_role;

DO $restore_transitions$
DECLARE
    child_guarded BOOLEAN;
    denied BOOLEAN;
BEGIN

    denied := FALSE;
    BEGIN
        PERFORM public.manage_employee_transition(
            'RESTORE', 'E902', UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;

    IF NOT denied THEN
        RAISE EXCEPTION
            'A User without EMPLOYEE_DELETE unexpectedly restored an Employee';
    END IF;

    IF NOT public.manage_employee_transition(
        'RESTORE', 'E901', UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'An Admin could not restore a soft-deleted Employee';
    END IF;

    child_guarded := FALSE;
    BEGIN
        PERFORM public.manage_employee_transition(
            'DELETE', 'E903', UUID '00000000-0000-4000-8000-000000000023'
        );
    EXCEPTION WHEN raise_exception THEN
        child_guarded := TRUE;
    END;
    IF NOT child_guarded THEN
        RAISE EXCEPTION 'Active Job History or Sales records did not block deletion';
    END IF;

    IF NOT public.manage_employee_transition(
        'DELETE', 'E906', UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'An Admin could not soft-delete an Employee';
    END IF;
    IF NOT public.manage_employee_transition(
        'RESTORE', 'E906', UUID '00000000-0000-4000-8000-000000000024'
    ) THEN
        RAISE EXCEPTION 'A Superadmin could not restore a soft-deleted Employee';
    END IF;

    IF public.manage_employee_transition(
        'RESTORE', 'E904', UUID '00000000-0000-4000-8000-000000000023'
    ) OR public.manage_employee_transition(
        'RESTORE', 'E905', UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'Restore accepted an Employee whose status and deletion flag disagree';
    END IF;
END;
$restore_transitions$;

RESET ROLE;

DO $assertions$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E901' AND status = 'Active' AND is_deleted = FALSE
          AND hiredate = DATE '2020-01-02' AND sepdate = DATE '2024-06-30'
          AND stamp LIKE 'RESTORE verify.employee.admin@example.invalid %'
    ) THEN
        RAISE EXCEPTION
            'Admin restore did not synchronize flags, preserve dates, and stamp the actor';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'employee' AND record_key = 'E901'
          AND action = 'DELETE'
          AND action_by = 'verify.employee.user@example.invalid'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'employee' AND record_key = 'E901'
          AND action = 'RESTORE'
          AND action_by = 'verify.employee.admin@example.invalid'
    ) THEN
        RAISE EXCEPTION 'Employee transition audit records did not preserve the acting user';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E906' AND status = 'Active' AND is_deleted = FALSE
          AND hiredate = DATE '2019-03-04' AND sepdate = DATE '2022-05-06'
          AND stamp LIKE 'RESTORE verify.employee.superadmin@example.invalid %'
    ) THEN
        RAISE EXCEPTION
            'Superadmin restore did not synchronize flags, preserve dates, and stamp the actor';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E902' AND status = 'Active' AND is_deleted = FALSE
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E903' AND status = 'Active' AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'Unauthorized or child-blocked deletion changed Employee state';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E904' AND status = 'Inactive' AND is_deleted = FALSE
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E905' AND status = 'Active' AND is_deleted = TRUE
          AND sepdate = DATE '2023-02-03'
    ) THEN
        RAISE EXCEPTION 'Inconsistent Employee states were changed by Restore';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901' AND jobcode = 'J901'
          AND effdate = DATE '2021-01-01' AND is_deleted = TRUE
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'S901' AND empno = 'E901' AND is_deleted = TRUE
    ) THEN
        RAISE EXCEPTION 'Soft delete or restore changed related Job History or Sales records';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.jobhistory
        WHERE empno = 'E903' AND jobcode = 'J903' AND is_deleted = FALSE
    ) OR NOT EXISTS (
        SELECT 1 FROM public.sales
        WHERE transno = 'S903' AND empno = 'E903' AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'The active child records blocking deletion were changed';
    END IF;
END;
$assertions$;

ROLLBACK;
