-- Fictional HR demo records with effective-dated assignments for development and QA.
-- Stable IDs and conflict-safe inserts make this seed safe to rerun without overwriting data.

INSERT INTO public."DEPARTMENT" (
    department_id, department_name, status, stamp
)
VALUES
    ('D-005', 'People Operations', 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM'),
    ('D-006', 'Talent Acquisition', 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM')
ON CONFLICT (department_id) DO NOTHING;

INSERT INTO public."JOB" (
    job_id, job_title, status, stamp
)
VALUES
    ('J-005', 'HR Coordinator', 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM'),
    ('J-006', 'HR Business Partner', 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM'),
    ('J-007', 'Recruiter', 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM')
ON CONFLICT (job_id) DO NOTHING;

INSERT INTO public."EMPLOYEE" (
    employee_id,
    first_name,
    last_name,
    gender,
    birth_date,
    hire_date,
    sep_date,
    status,
    stamp
)
VALUES
    ('E-005', 'Riley', 'Stone', 'F', DATE '1992-04-15', DATE '2021-02-15', NULL, 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM'),
    ('E-006', 'Jordan', 'Vale', 'M', DATE '1990-11-07', DATE '2022-10-10', NULL, 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM'),
    ('E-007', 'Casey', 'Morrow', 'F', DATE '1989-06-22', DATE '2020-05-04', NULL, 'Active', 'CREATED demo_seed 2026-01-01 9:00 AM')
ON CONFLICT (employee_id) DO NOTHING;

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
    ('E-005', 'J-005', DATE '2021-02-15', 48000.00, 'D-005', 'Active', 'CREATED demo_seed 2021-02-15 9:00 AM'),
    ('E-005', 'J-006', DATE '2024-07-01', 62000.00, 'D-006', 'Active', 'CREATED demo_seed 2024-07-01 9:00 AM'),
    ('E-006', 'J-007', DATE '2022-10-10', 56000.00, 'D-006', 'Active', 'CREATED demo_seed 2022-10-10 9:00 AM'),
    ('E-007', 'J-005', DATE '2020-05-04', 46000.00, 'D-005', 'Active', 'CREATED demo_seed 2020-05-04 9:00 AM'),
    ('E-007', 'J-006', DATE '2022-06-01', 52000.00, 'D-006', 'Inactive', 'DELETED demo_seed 2023-02-01 9:00 AM'),
    ('E-007', 'J-007', DATE '2024-03-15', 60000.00, 'D-006', 'Active', 'CREATED demo_seed 2024-03-15 9:00 AM')
ON CONFLICT (employee_id, job_id, effective_date) DO NOTHING;
