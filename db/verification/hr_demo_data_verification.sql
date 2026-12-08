-- Run after migrations and two consecutive `npm run db:seed` executions.
-- Read-only checks for the fictional HR demo fixtures and HR relationship integrity.

DO $verification$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('D-005', 'People Operations'),
            ('D-006', 'Talent Acquisition')
        ) AS expected(department_id, department_name)
        LEFT JOIN public."DEPARTMENT" AS department USING (department_id)
        WHERE department.department_id IS NULL
           OR department.department_name IS DISTINCT FROM expected.department_name
           OR department.status IS DISTINCT FROM 'Active'
           OR department.stamp IS DISTINCT FROM 'CREATED demo_seed 2026-01-01 9:00 AM'
    ) OR (
        SELECT COUNT(*)
        FROM public."DEPARTMENT"
        WHERE department_id IN ('D-005', 'D-006')
    ) <> 2 THEN
        RAISE EXCEPTION 'HR demo departments do not match the expected fixtures';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('J-005', 'HR Coordinator'),
            ('J-006', 'HR Business Partner'),
            ('J-007', 'Recruiter')
        ) AS expected(job_id, job_title)
        LEFT JOIN public."JOB" AS job USING (job_id)
        WHERE job.job_id IS NULL
           OR job.job_title IS DISTINCT FROM expected.job_title
           OR job.status IS DISTINCT FROM 'Active'
           OR job.stamp IS DISTINCT FROM 'CREATED demo_seed 2026-01-01 9:00 AM'
    ) OR (
        SELECT COUNT(*)
        FROM public."JOB"
        WHERE job_id IN ('J-005', 'J-006', 'J-007')
    ) <> 3 THEN
        RAISE EXCEPTION 'HR demo jobs do not match the expected fixtures';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('E-005', 'Riley', 'Stone', 'F', DATE '1992-04-15', DATE '2021-02-15'),
            ('E-006', 'Jordan', 'Vale', 'M', DATE '1990-11-07', DATE '2022-10-10'),
            ('E-007', 'Casey', 'Morrow', 'F', DATE '1989-06-22', DATE '2020-05-04')
        ) AS expected(employee_id, first_name, last_name, gender, birth_date, hire_date)
        LEFT JOIN public."EMPLOYEE" AS employee USING (employee_id)
        WHERE employee.employee_id IS NULL
           OR employee.first_name IS DISTINCT FROM expected.first_name
           OR employee.last_name IS DISTINCT FROM expected.last_name
           OR employee.gender IS DISTINCT FROM expected.gender
           OR employee.birth_date IS DISTINCT FROM expected.birth_date
           OR employee.hire_date IS DISTINCT FROM expected.hire_date
           OR employee.sep_date IS NOT NULL
           OR employee.status IS DISTINCT FROM 'Active'
           OR employee.stamp IS DISTINCT FROM 'CREATED demo_seed 2026-01-01 9:00 AM'
    ) OR (
        SELECT COUNT(*)
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
    ) <> 3 THEN
        RAISE EXCEPTION 'HR demo employees do not match the expected fixtures';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM (VALUES
            ('E-005', 'J-005', DATE '2021-02-15', 48000.00::NUMERIC, 'D-005', 'Active', 'CREATED demo_seed 2021-02-15 9:00 AM'),
            ('E-005', 'J-006', DATE '2024-07-01', 62000.00::NUMERIC, 'D-006', 'Active', 'CREATED demo_seed 2024-07-01 9:00 AM'),
            ('E-006', 'J-007', DATE '2022-10-10', 56000.00::NUMERIC, 'D-006', 'Active', 'CREATED demo_seed 2022-10-10 9:00 AM'),
            ('E-007', 'J-005', DATE '2020-05-04', 46000.00::NUMERIC, 'D-005', 'Active', 'CREATED demo_seed 2020-05-04 9:00 AM'),
            ('E-007', 'J-006', DATE '2022-06-01', 52000.00::NUMERIC, 'D-006', 'Inactive', 'DELETED demo_seed 2023-02-01 9:00 AM'),
            ('E-007', 'J-007', DATE '2024-03-15', 60000.00::NUMERIC, 'D-006', 'Active', 'CREATED demo_seed 2024-03-15 9:00 AM')
        ) AS expected(employee_id, job_id, effective_date, salary, department_id, status, stamp)
        LEFT JOIN public."JOBHISTORY" AS history
          USING (employee_id, job_id, effective_date)
        WHERE history.employee_id IS NULL
           OR history.salary IS DISTINCT FROM expected.salary
           OR history.department_id IS DISTINCT FROM expected.department_id
           OR history.status IS DISTINCT FROM expected.status
           OR history.stamp IS DISTINCT FROM expected.stamp
    ) OR (
        SELECT COUNT(*)
        FROM public."JOBHISTORY"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
    ) <> 6 THEN
        RAISE EXCEPTION 'HR demo job-history rows do not match the expected fixtures';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public."JOBHISTORY"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
          AND status = 'Active'
    ) <> 5 OR (
        SELECT COUNT(DISTINCT employee_id)
        FROM public."JOBHISTORY"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
          AND status = 'Active'
    ) <> 3 THEN
        RAISE EXCEPTION 'Each HR demo employee must have an active job-history assignment';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public."JOBHISTORY"
        WHERE employee_id = 'E-005'
          AND status = 'Active'
    ) <> 2 OR (
        SELECT COUNT(DISTINCT (job_id, department_id))
        FROM public."JOBHISTORY"
        WHERE employee_id = 'E-005'
          AND status = 'Active'
    ) <> 2 THEN
        RAISE EXCEPTION 'Employee E-005 must have two active effective-dated assignments showing a job or department change';
    END IF;

    IF EXISTS (
        SELECT employee_id
        FROM public."JOBHISTORY"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
        GROUP BY employee_id
        HAVING COUNT(*) <> COUNT(DISTINCT effective_date)
    ) THEN
        RAISE EXCEPTION 'HR demo job-history effective dates must be distinct for each employee';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id IN ('E-005', 'E-006', 'E-007')
          AND sep_date IS NOT NULL
          AND sep_date < hire_date
    ) THEN
        RAISE EXCEPTION 'An HR demo employee has a separation date before their hire date';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."JOBHISTORY" AS history
        LEFT JOIN public."EMPLOYEE" AS employee
          ON employee.employee_id = history.employee_id
        LEFT JOIN public."JOB" AS job
          ON job.job_id = history.job_id
        LEFT JOIN public."DEPARTMENT" AS department
          ON department.department_id = history.department_id
        WHERE employee.employee_id IS NULL
           OR job.job_id IS NULL
           OR (history.department_id IS NOT NULL AND department.department_id IS NULL)
    ) THEN
        RAISE EXCEPTION 'JOBHISTORY contains an orphaned employee, job, or department relationship';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."DEPARTMENT"
        WHERE department_id = 'D-001'
          AND department_name = 'Engineering'
          AND stamp = 'CREATED system 2026-01-01 9:00 AM'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."JOB"
        WHERE job_id = 'J-001'
          AND job_title = 'Software Engineer'
          AND stamp = 'CREATED system 2026-01-01 9:00 AM'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."EMPLOYEE"
        WHERE employee_id = 'E-001'
          AND first_name = 'Maria'
          AND last_name = 'Santos'
          AND hire_date = DATE '2020-03-01'
          AND stamp = 'CREATED system 2026-01-15 10:00 AM'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."JOBHISTORY"
        WHERE employee_id = 'E-001'
          AND job_id = 'J-001'
          AND effective_date = DATE '2020-03-01'
          AND salary = 45000.00
          AND department_id = 'D-001'
          AND stamp = 'CREATED system 2020-03-01 9:00 AM'
    ) THEN
        RAISE EXCEPTION 'Existing migration sample data was changed by the repeatable HR seed';
    END IF;
END;
$verification$;

SELECT 'hr_demo_departments' AS check_name, 2 AS expected_count,
       COUNT(*) AS actual_count, COUNT(*) = 2 AS passed
FROM public."DEPARTMENT"
WHERE department_id IN ('D-005', 'D-006')
UNION ALL
SELECT 'hr_demo_jobs', 3, COUNT(*), COUNT(*) = 3
FROM public."JOB"
WHERE job_id IN ('J-005', 'J-006', 'J-007')
UNION ALL
SELECT 'hr_demo_employees', 3, COUNT(*), COUNT(*) = 3
FROM public."EMPLOYEE"
WHERE employee_id IN ('E-005', 'E-006', 'E-007')
UNION ALL
SELECT 'hr_demo_job_history', 6, COUNT(*), COUNT(*) = 6
FROM public."JOBHISTORY"
WHERE employee_id IN ('E-005', 'E-006', 'E-007')
ORDER BY check_name;
