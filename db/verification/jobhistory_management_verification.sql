-- CI-only runtime verification for the ephemeral hope_test_development database.
-- All application and audit fixtures are rolled back at the end.
BEGIN;

DO $database_guard$
BEGIN
    IF current_database() <> 'hope_test_development' THEN
        RAISE EXCEPTION
            'Job History verification is restricted to hope_test_development';
    END IF;
END;
$database_guard$;

DO $function_privileges$
DECLARE
    management_function REGPROCEDURE :=
        'public.manage_jobhistory(text,text,text,date,text,text,date,numeric,uuid)'::REGPROCEDURE;
BEGIN
    IF NOT has_function_privilege('service_role', management_function, 'EXECUTE')
       OR has_function_privilege('authenticated', management_function, 'EXECUTE')
       OR has_function_privilege('anon', management_function, 'EXECUTE') THEN
        RAISE EXCEPTION
            'Job History RPC must be executable only by service_role';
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
        ('00000000-0000-4000-8000-000000000021', 'emp.user@ci.invalid'),
        ('00000000-0000-4000-8000-000000000022', 'emp.noright@ci.invalid'),
        ('00000000-0000-4000-8000-000000000023', 'emp.admin@ci.invalid'),
        ('00000000-0000-4000-8000-000000000024', 'emp.super@ci.invalid')
    ) AS fixture(auth_user_id, email)
    JOIN auth.users AS existing_user
      ON existing_user.id = fixture.auth_user_id::UUID
     AND lower(existing_user.email) = lower(fixture.email);

    IF fixture_count <> 4 THEN
        RAISE EXCEPTION
            'Expected 4 pre-seeded Job History Auth fixtures, found %',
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
    ('Job History', 'User', 'emp.user@ci.invalid', 'User', '00000000-0000-4000-8000-000000000021'),
    ('Job History', 'NoRight', 'emp.noright@ci.invalid', 'User', '00000000-0000-4000-8000-000000000022'),
    ('Job History', 'Admin', 'emp.admin@ci.invalid', 'Admin', '00000000-0000-4000-8000-000000000023'),
    ('Job History', 'Superadmin', 'emp.super@ci.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000024')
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
     WHERE email = 'emp.super@ci.invalid'),
    TRUE
);
INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, permission.id, grantor.id
FROM public.app_user AS target
JOIN public.rights AS permission
  ON permission.code IN (
      'JOBHISTORY_VIEW',
      'JOBHISTORY_ADD',
      'JOBHISTORY_EDIT',
      'JOBHISTORY_DELETE'
  )
 AND permission.status = 'Active'
JOIN public.module AS module
  ON module.id = permission.module_id
 AND module.code = 'HR'
 AND module.status = 'Active'
JOIN public.app_user AS grantor
  ON grantor.email = 'emp.super@ci.invalid'
WHERE target.email = 'emp.user@ci.invalid';

DO $fixture_guard$
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.employee WHERE empno = 'E901'
    ) OR EXISTS (
        SELECT 1 FROM public.job WHERE jobcode IN ('JH01', 'JH02', 'JH03')
    ) OR EXISTS (
        SELECT 1 FROM public.department WHERE deptcode = 'Z91'
    ) THEN
        RAISE EXCEPTION 'Job History verification fixture records already exist';
    END IF;
END;
$fixture_guard$;

INSERT INTO public.employee (
    empno, firstname, lastname, gender, hiredate, sepdate, status, is_deleted
) VALUES (
    'E901', 'Job', 'History', 'F', DATE '2020-01-02', DATE '2024-06-30', 'Active', FALSE
);
INSERT INTO public.department (deptcode, deptname)
VALUES ('Z91', 'Verify Department');
INSERT INTO public.job (jobcode, jobdesc)
VALUES
    ('JH01', 'Verify Job One'),
    ('JH02', 'Verify Job Two'),
    ('JH03', 'Verify Job Three');
SELECT set_config('app.username', 'emp.super@ci.invalid', TRUE);
INSERT INTO public.jobhistory (
    empno, jobcode, effdate, salary, deptcode, status, is_deleted
) VALUES
    ('E901', 'JH03', DATE '2022-01-01', 2100.00, 'Z91', 'Inactive', TRUE),
    ('E901', 'JH03', DATE '2023-01-01', 2200.00, 'Z91', 'Inactive', TRUE),
    ('E901', 'JH03', DATE '2024-01-01', 2300.00, 'Z91', 'Inactive', TRUE),
    ('E901', 'JH03', DATE '2025-01-01', 2400.00, 'Z91', 'Inactive', TRUE);

SET LOCAL session_replication_role = replica;
UPDATE public.jobhistory
SET is_deleted = FALSE
WHERE empno = 'E901'
  AND jobcode = 'JH03'
  AND effdate = DATE '2024-01-01';
UPDATE public.jobhistory
SET status = 'Active'
WHERE empno = 'E901'
  AND jobcode = 'JH03'
  AND effdate = DATE '2025-01-01';
SET LOCAL session_replication_role = origin;

SET LOCAL ROLE service_role;

DO $inconsistent_state_restore_rejected$
BEGIN
    IF public.manage_jobhistory(
        'RESTORE', 'E901', 'JH03', DATE '2024-01-01',
        NULL, NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION
            'RESTORE accepted Inactive status with is_deleted=false';
    END IF;

    IF public.manage_jobhistory(
        'RESTORE', 'E901', 'JH03', DATE '2025-01-01',
        NULL, NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION
            'RESTORE accepted Active status with is_deleted=true';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH03'
          AND effdate = DATE '2024-01-01'
          AND status = 'Inactive'
          AND is_deleted = FALSE
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH03'
          AND effdate = DATE '2025-01-01'
          AND status = 'Active'
          AND is_deleted = TRUE
    ) THEN
        RAISE EXCEPTION
            'A rejected RESTORE changed an inconsistent Job History row';
    END IF;
END;
$inconsistent_state_restore_rejected$;

DO $authorized_add_and_edit$
DECLARE
    duplicate_rejected BOOLEAN := FALSE;
    invalid_employee_rejected BOOLEAN := FALSE;
    invalid_job_rejected BOOLEAN := FALSE;
    invalid_department_rejected BOOLEAN := FALSE;
    negative_salary_rejected BOOLEAN := FALSE;
    excessive_salary_rejected BOOLEAN := FALSE;
    overprecision_salary_rejected BOOLEAN := FALSE;
BEGIN
    IF NOT public.manage_jobhistory(
        'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
        DATE '2021-01-01', 1000.00,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'Authorized User could not add Job History';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH01'
          AND effdate = DATE '2021-01-01'
          AND status = 'Active'
          AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION
            'ADD did not keep Job History status and is_deleted consistent';
    END IF;

    IF NOT public.manage_jobhistory(
        'EDIT', 'E901', 'JH01', DATE '2021-01-01', 'JH02', 'Z91',
        DATE '2021-01-01', 1250.00,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'Authorized User could not edit active Job History';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH02'
          AND effdate = DATE '2021-01-01'
          AND salary = 1250.00
          AND deptcode = 'Z91'
          AND status = 'Active'
          AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION
            'ADD or EDIT did not keep Job History status and is_deleted consistent';
    END IF;

    IF NOT public.manage_jobhistory(
        'ADD', 'E901', NULL, NULL, 'JH03', 'Z91',
        DATE '2021-02-01', 0,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'A zero Job History salary was not accepted';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH03'
          AND effdate = DATE '2021-02-01'
          AND salary = 0.00
          AND status = 'Active'
          AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'A zero Job History salary was not persisted as zero';
    END IF;

    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E999', NULL, NULL, 'JH01', 'Z91',
            DATE '2021-03-01', 1000.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN foreign_key_violation THEN
        invalid_employee_rejected := TRUE;
    END;
    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH99', 'Z91',
            DATE '2021-03-02', 1000.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN foreign_key_violation THEN
        invalid_job_rejected := TRUE;
    END;
    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH01', 'Z99',
            DATE '2021-03-03', 1000.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN foreign_key_violation THEN
        invalid_department_rejected := TRUE;
    END;
    IF NOT invalid_employee_rejected
       OR NOT invalid_job_rejected
       OR NOT invalid_department_rejected THEN
        RAISE EXCEPTION
            'Job History ADD must reject invalid Employee, Job, and Department references';
    END IF;

    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
            DATE '2021-03-04', -0.01,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN SQLSTATE '22023' THEN
        negative_salary_rejected := TRUE;
    END;
    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
            DATE '2021-03-05', 100000000.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN SQLSTATE '22023' THEN
        excessive_salary_rejected := TRUE;
    END;
    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
            DATE '2021-03-06', 1.001,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN SQLSTATE '22023' THEN
        overprecision_salary_rejected := TRUE;
    END;
    IF NOT negative_salary_rejected
       OR NOT excessive_salary_rejected
       OR NOT overprecision_salary_rejected THEN
        RAISE EXCEPTION
            'Job History ADD must reject negative, out-of-range, and overprecision salaries';
    END IF;

    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
            DATE '2021-01-01', 1300.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN unique_violation THEN
        duplicate_rejected := TRUE;
    END;

    IF NOT duplicate_rejected THEN
        RAISE EXCEPTION
            'A second active Employee and Effective Date was accepted';
    END IF;
END;
$authorized_add_and_edit$;

DO $unauthorized_actions$
DECLARE
    denied BOOLEAN := FALSE;
BEGIN
    BEGIN
        PERFORM public.manage_jobhistory(
            'ADD', 'E901', NULL, NULL, 'JH03', 'Z91',
            DATE '2022-01-01', 1400.00,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without JOBHISTORY_ADD unexpectedly added a record';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_jobhistory(
            'EDIT', 'E901', 'JH02', DATE '2021-01-01', 'JH01', 'Z91',
            DATE '2021-01-01', 1500.00,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without JOBHISTORY_EDIT unexpectedly edited a record';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_jobhistory(
            'DELETE', 'E901', 'JH02', DATE '2021-01-01',
            NULL, NULL, NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without JOBHISTORY_DELETE unexpectedly deleted a record';
    END IF;
END;
$unauthorized_actions$;

DO $delete_and_user_restore$
DECLARE
    denied BOOLEAN := FALSE;
BEGIN
    IF NOT public.manage_jobhistory(
        'DELETE', 'E901', 'JH02', DATE '2021-01-01',
        NULL, NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'Authorized User could not soft-delete Job History';
    END IF;

    BEGIN
        PERFORM public.manage_jobhistory(
            'RESTORE', 'E901', 'JH02', DATE '2021-01-01',
            NULL, NULL, NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION
            'A User with JOBHISTORY_DELETE unexpectedly restored a record';
    END IF;
END;
$delete_and_user_restore$;

DO $delete_assertions$
DECLARE
    deleted_record public.jobhistory%ROWTYPE;
BEGIN
    SELECT *
    INTO deleted_record
    FROM public.jobhistory
    WHERE empno = 'E901'
      AND jobcode = 'JH02'
      AND effdate = DATE '2021-01-01';

    IF NOT FOUND
       OR deleted_record.is_deleted IS DISTINCT FROM TRUE
       OR deleted_record.status IS DISTINCT FROM 'Inactive'
       OR deleted_record.deptcode IS DISTINCT FROM 'Z91'
       OR deleted_record.salary IS DISTINCT FROM 1250.00
       OR deleted_record.stamp NOT LIKE 'DELETE emp.user@ci.invalid %' THEN
        RAISE EXCEPTION
            'Delete did not retain the Job History record and stamp its actor';
    END IF;
END;
$delete_assertions$;

DO $admin_restore_and_conflict$
DECLARE
    restore_conflict_rejected BOOLEAN := FALSE;
BEGIN
    IF NOT public.manage_jobhistory(
        'RESTORE', 'E901', 'JH02', DATE '2021-01-01',
        NULL, NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'Admin could not restore Job History';
    END IF;

    IF NOT public.manage_jobhistory(
        'ADD', 'E901', NULL, NULL, 'JH01', 'Z91',
        DATE '2022-01-01', 2000.00,
        UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'Admin could not add the restore-conflict fixture';
    END IF;

    BEGIN
        PERFORM public.manage_jobhistory(
            'RESTORE', 'E901', 'JH03', DATE '2022-01-01',
            NULL, NULL, NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000023'
        );
    EXCEPTION WHEN unique_violation THEN
        restore_conflict_rejected := TRUE;
    END;

    IF NOT restore_conflict_rejected THEN
        RAISE EXCEPTION
            'Restore accepted a duplicate active Employee and Effective Date';
    END IF;

    IF NOT public.manage_jobhistory(
        'RESTORE', 'E901', 'JH03', DATE '2023-01-01',
        NULL, NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000024'
    ) THEN
        RAISE EXCEPTION 'Superadmin could not restore Job History';
    END IF;
END;
$admin_restore_and_conflict$;

RESET ROLE;

DO $preservation_and_audit_assertions$
DECLARE
    record_row public.jobhistory%ROWTYPE;
BEGIN
    SELECT *
    INTO record_row
    FROM public.jobhistory
    WHERE empno = 'E901'
      AND jobcode = 'JH02'
      AND effdate = DATE '2021-01-01';

    IF NOT FOUND
       OR record_row.is_deleted IS DISTINCT FROM FALSE
       OR record_row.status IS DISTINCT FROM 'Active'
       OR record_row.deptcode IS DISTINCT FROM 'Z91'
       OR record_row.salary IS DISTINCT FROM 1250.00
       OR record_row.stamp NOT LIKE 'RESTORE emp.admin@ci.invalid %' THEN
        RAISE EXCEPTION
            'Restore did not preserve the Job History record or stamp its actor';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.employee
        WHERE empno = 'E901'
          AND hiredate = DATE '2020-01-02'
          AND sepdate = DATE '2024-06-30'
          AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'Job History actions changed the Employee or separation date';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.job
        WHERE jobcode IN ('JH01', 'JH02', 'JH03')
    ) OR (
        SELECT COUNT(*)
        FROM public.job
        WHERE jobcode IN ('JH01', 'JH02', 'JH03')
    ) <> 3 THEN
        RAISE EXCEPTION 'Job History actions changed existing Job records';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.department
        WHERE deptcode = 'Z91'
          AND deptname = 'Verify Department'
          AND is_deleted = FALSE
    ) THEN
        RAISE EXCEPTION 'Job History actions changed the existing Department record';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'jobhistory'
          AND action = 'DELETE'
          AND record_key = 'E901|JH02|2021-01-01'
          AND action_by = 'emp.user@ci.invalid'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'jobhistory'
          AND action = 'RESTORE'
          AND record_key = 'E901|JH02|2021-01-01'
          AND action_by = 'emp.admin@ci.invalid'
    ) THEN
        RAISE EXCEPTION
            'Job History delete/restore audit rows did not record their actors';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.jobhistory
        WHERE empno = 'E901'
          AND jobcode = 'JH03'
          AND effdate = DATE '2023-01-01'
          AND salary = 2200.00
          AND deptcode = 'Z91'
          AND status = 'Active'
          AND is_deleted = FALSE
          AND stamp LIKE 'RESTORE emp.super@ci.invalid %'
    ) THEN
        RAISE EXCEPTION
            'Superadmin restore did not preserve the record or stamp its actor';
    END IF;
END;
$preservation_and_audit_assertions$;

ROLLBACK;
