BEGIN;

INSERT INTO auth.users (id, email, email_confirmed_at)
VALUES
    ('00000000-0000-4000-8000-000000000142', 'reports.admin@example.invalid', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000143', 'reports.superadmin@example.invalid', CURRENT_TIMESTAMP),
    ('00000000-0000-4000-8000-000000000144', 'reports.active-only@example.invalid', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO UPDATE
SET email = EXCLUDED.email,
    email_confirmed_at = EXCLUDED.email_confirmed_at;

INSERT INTO public.app_user (
    first_name, last_name, email, role_id, auth_user_id, approval_status,
    status, is_blocked, email_verified_at
)
SELECT fixture.first_name,
       fixture.last_name,
       fixture.email,
       account_role.id,
       fixture.auth_user_id,
       'Approved',
       'Active',
       FALSE,
       auth_user.email_confirmed_at
FROM (VALUES
    ('Reports', 'Admin', 'reports.admin@example.invalid', 'Admin', '00000000-0000-4000-8000-000000000142'::UUID),
    ('Reports', 'Superadmin', 'reports.superadmin@example.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000143'::UUID),
    ('Reports', 'ActiveOnly', 'reports.active-only@example.invalid', 'User', '00000000-0000-4000-8000-000000000144'::UUID)
) AS fixture(first_name, last_name, email, role_name, auth_user_id)
JOIN public.role AS account_role
  ON account_role.name = fixture.role_name
JOIN auth.users AS auth_user
  ON auth_user.id = fixture.auth_user_id
 AND auth_user.email = fixture.email;

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT
     FROM public.app_user
     WHERE email = 'reports.superadmin@example.invalid'),
    TRUE
);

INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, report_right.id, actor.id
FROM public.app_user AS actor
JOIN public.app_user AS target
  ON target.email = 'reports.active-only@example.invalid'
JOIN public.rights AS report_right
  ON report_right.code = 'REPORT_ACTIVE_EMPLOYEES'
WHERE actor.email = 'reports.superadmin@example.invalid';

INSERT INTO public."DEPARTMENT" (
    department_id, department_name, status, stamp
)
VALUES ('D1421', 'Report Fixture Dept', 'Active', 'CREATED db_verification');

INSERT INTO public."JOB" (job_id, job_title, status, stamp)
VALUES
    ('J1421', 'Report Engineer', 'Active', 'CREATED db_verification'),
    ('J1422', 'Future Manager', 'Active', 'CREATED db_verification');

INSERT INTO public."EMPLOYEE" (
    employee_id, first_name, last_name, gender, birth_date, hire_date,
    sep_date, status, stamp
)
VALUES
    ('Z1421', 'Active', 'Separated', 'F', '1990-01-01', '2020-01-01',
     '2024-01-01', 'Active', 'CREATED db_verification'),
    ('Z1422', 'No', 'History', 'M', '1991-02-02', '2021-02-02',
     NULL, 'Active', 'CREATED db_verification'),
    ('Z1423', 'Inactive', 'Employee', 'F', '1992-03-03', '2022-03-03',
     NULL, 'Inactive', 'CREATED db_verification'),
    ('Z1424', 'Multiple', 'History', 'M', '1993-04-04', '2020-04-04',
     NULL, 'Active', 'CREATED db_verification');

INSERT INTO public."JOBHISTORY" (
    employee_id, job_id, effective_date, salary, department_id, status, stamp
)
VALUES
    ('Z1423', 'J1421', '2022-01-01', 45000.00, 'D1421', 'Inactive', 'CREATED db_verification'),
    ('Z1424', 'J1421', '2023-01-01', 60000.00, 'D1421', 'Active', 'CREATED db_verification'),
    ('Z1424', 'J1421', '2024-01-01', 65000.00, 'D1421', 'Inactive', 'EDITED db_verification'),
    ('Z1424', 'J1422', '2030-01-01', 90000.00, 'D1421', 'Active', 'EDITED db_verification');

INSERT INTO public."CUSTOMER" (
    customer_id, customer_name, customer_address, terms, status, stamp
)
VALUES
    ('C14201', 'Boundary Customer One', 'Verification', 'COD', 'Active', 'CREATED db_verification'),
    ('C14202', 'Boundary Customer Two', 'Verification', 'COD', 'Active', 'CREATED db_verification'),
    ('C14203', 'Inactive Customer', 'Verification', 'COD', 'Inactive', 'CREATED db_verification');

INSERT INTO public."PRODUCT" (product_id, product_name, unit, status, stamp)
VALUES
    ('Q1421', 'Tie Product One', 'pc', 'Active', 'CREATED db_verification'),
    ('Q1422', 'Tie Product Two', 'pc', 'Inactive', 'CREATED db_verification'),
    ('Q1423', 'Unpriced Product', 'pc', 'Active', 'CREATED db_verification');

INSERT INTO public."PRICEHIST" (
    product_id, effective_date, unit_price, status, stamp
)
VALUES
    ('Q1421', '2025-01-01', 10.00, 'Active', 'CREATED db_verification'),
    ('Q1422', '2025-01-01', 5.00, 'Inactive', 'CREATED db_verification');

INSERT INTO public."SALES" (sale_id, sale_date, customer_id, status, stamp)
VALUES
    ('S142001', '2025-06-01', 'C14201', 'Active', 'CREATED db_verification'),
    ('S142002', '2025-06-15', 'C14202', 'Active', 'CREATED db_verification'),
    ('S142003', '2025-06-30', 'C14203', 'Active', 'CREATED db_verification'),
    ('S142004', '2025-05-31', 'C14201', 'Active', 'CREATED db_verification'),
    ('S142005', '2025-07-01', 'C14202', 'Active', 'CREATED db_verification'),
    ('S142006', '2025-06-15', 'C14201', 'Inactive', 'CREATED db_verification'),
    ('S142007', '2025-06-15', 'C14201', 'Active', 'CREATED db_verification'),
    ('S142008', '2025-07-01', 'C14202', 'Active', 'CREATED db_verification');

INSERT INTO public."SALESDETAIL" (
    sale_id, product_id, quantity, status, stamp
)
VALUES
    ('S142001', 'Q1421', 3.00, 'Active', 'CREATED db_verification'),
    ('S142002', 'Q1421', 3.00, 'Active', 'CREATED db_verification'),
    ('S142003', 'Q1422', 6.00, 'Active', 'CREATED db_verification'),
    ('S142004', 'Q1421', 100.00, 'Active', 'CREATED db_verification'),
    ('S142005', 'Q1421', 100.00, 'Active', 'CREATED db_verification'),
    ('S142006', 'Q1421', 100.00, 'Active', 'CREATED db_verification'),
    ('S142007', 'Q1421', 100.00, 'Inactive', 'CREATED db_verification'),
    ('S142008', 'Q1423', 1.00, 'Active', 'CREATED db_verification');

DO $verification$
DECLARE
    admin_id BIGINT;
    limited_user_id BIGINT;
    active_count INTEGER;
    all_count INTEGER;
    history_count INTEGER;
    report_count INTEGER;
    result_row RECORD;
    denied BOOLEAN;
BEGIN
    SELECT id INTO admin_id
    FROM public.app_user
    WHERE email = 'reports.admin@example.invalid';

    SELECT id INTO limited_user_id
    FROM public.app_user
    WHERE email = 'reports.active-only@example.invalid';

    SELECT COUNT(*) INTO active_count
    FROM public.report_active_employees(admin_id, DATE '2026-12-08')
    WHERE employee_id IN ('Z1421', 'Z1422', 'Z1423', 'Z1424');

    IF active_count <> 3
       OR NOT EXISTS (
           SELECT 1
           FROM public.report_active_employees(admin_id, DATE '2026-12-08')
           WHERE employee_id = 'Z1421'
             AND status = 'Active'
             AND sep_date = DATE '2024-01-01'
       )
       OR EXISTS (
           SELECT 1
           FROM public.report_active_employees(admin_id, DATE '2026-12-08')
           WHERE employee_id = 'Z1423'
       ) THEN
        RAISE EXCEPTION 'Active employee report must use status, not separation date';
    END IF;

    SELECT COUNT(*) INTO all_count
    FROM public.report_employee_master_list(admin_id, DATE '2026-12-08')
    WHERE employee_id IN ('Z1421', 'Z1422', 'Z1423', 'Z1424');

    IF all_count <> 4
       OR NOT EXISTS (
           SELECT 1
           FROM public.report_all_employees(admin_id, DATE '2026-12-08')
           WHERE employee_id = 'Z1423'
             AND status = 'Inactive'
             AND stamp = 'CREATED db_verification'
       ) THEN
        RAISE EXCEPTION 'Master/all employee reports must retain inactive status and stamp';
    END IF;

    SELECT * INTO result_row
    FROM public.report_employee_master_list(admin_id, DATE '2026-12-08')
    WHERE employee_id = 'Z1424';

    IF result_row.employee_name <> 'Multiple History'
       OR result_row.job_title <> 'Report Engineer'
       OR result_row.department_name <> 'Report Fixture Dept'
       OR result_row.job_effective_date <> DATE '2023-01-01' THEN
        RAISE EXCEPTION 'Master list used future or inactive job history: %',
            row_to_json(result_row);
    END IF;

    SELECT * INTO result_row
    FROM public.report_employee_master_list(admin_id, DATE '2026-12-08')
    WHERE employee_id = 'Z1422';

    IF result_row.employee_name <> 'No History'
       OR result_row.job_title IS NOT NULL
       OR result_row.department_name IS NOT NULL
       OR result_row.job_effective_date IS NOT NULL THEN
        RAISE EXCEPTION 'Employee without job history was omitted or assigned a job';
    END IF;

    SELECT COUNT(*) INTO history_count
    FROM public.report_employee_job_history(admin_id)
    WHERE employee_id = 'Z1424';

    IF history_count <> 3
       OR NOT EXISTS (
           SELECT 1
           FROM public.report_employee_job_history(admin_id)
           WHERE employee_id = 'Z1424'
             AND effective_date = DATE '2030-01-01'
             AND job_title = 'Future Manager'
             AND salary = 90000.00
             AND history_status = 'Active'
             AND stamp = 'EDITED db_verification'
       )
       OR NOT EXISTS (
           SELECT 1
           FROM public.report_employee_job_history(admin_id)
           WHERE employee_id = 'Z1424'
             AND effective_date = DATE '2024-01-01'
             AND history_status = 'Inactive'
             AND salary = 65000.00
       ) THEN
        RAISE EXCEPTION 'Job history report did not preserve all effective-dated rows and status fields';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.report_employee_job_history(admin_id)
        WHERE employee_id = 'Z1422'
    ) THEN
        RAISE EXCEPTION 'Employee without history unexpectedly has job-history rows';
    END IF;

    SELECT COUNT(*) INTO active_count
    FROM public.report_active_employees(limited_user_id, DATE '2026-12-08')
    WHERE employee_id IN ('Z1421', 'Z1422', 'Z1424');

    IF active_count <> 3 THEN
        RAISE EXCEPTION 'User with REPORT_ACTIVE_EMPLOYEES was denied that report';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_all_employees(limited_user_id, DATE '2026-12-08');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Active-only report user was allowed to view all employees';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_employee_job_history(limited_user_id);
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'User without job-history right was allowed to read history';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_top_sales(
                admin_id, DATE '2025-06-01', DATE '2025-07-01', 2
        );
    EXCEPTION WHEN SQLSTATE '22000' THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Sales-value report did not reject an unresolved active sale line';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_sales(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 10
    );
    IF report_count <> 3 THEN
        RAISE EXCEPTION 'Top Sales must include both date boundaries and exclude outside/inactive rows';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_sales(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    );
    IF report_count <> 2 THEN
        RAISE EXCEPTION 'Top Sales did not enforce Top N';
    END IF;

    SELECT * INTO result_row
    FROM public.report_top_sales(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    )
    WHERE report_rank = 1;
    IF result_row.sale_id <> 'S142001'
       OR result_row.transaction_total <> 30.00
       OR result_row.sale_status <> 'Active' THEN
        RAISE EXCEPTION 'Top Sales tie was not broken by sale ID: %',
            row_to_json(result_row);
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_customers(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    );
    IF report_count <> 2 THEN
        RAISE EXCEPTION 'Top Customers did not enforce Top N';
    END IF;

    SELECT * INTO result_row
    FROM public.report_top_customers(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    )
    WHERE report_rank = 1;
    IF result_row.customer_id <> 'C14201'
       OR result_row.total_sales_value <> 30.00 THEN
        RAISE EXCEPTION 'Top Customer tie was not broken by customer ID: %',
            row_to_json(result_row);
    END IF;

    SELECT * INTO result_row
    FROM public.report_top_customers(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 10
    )
    WHERE customer_id = 'C14203';
    IF result_row.customer_status <> 'Inactive'
       OR result_row.total_sales_value <> 30.00 THEN
        RAISE EXCEPTION 'Top Customers filtered or lost the customer status';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_products(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    );
    IF report_count <> 2 THEN
        RAISE EXCEPTION 'Top Products did not enforce Top N';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_products(
        admin_id, DATE '2025-08-01', DATE '2025-08-31', 10
    );
    IF report_count <> 0 THEN
        RAISE EXCEPTION 'Top Products must return no rows for an empty date range';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_customers(
        admin_id, DATE '2025-08-01', DATE '2025-08-31', 10
    );
    IF report_count <> 0 THEN
        RAISE EXCEPTION 'Top Customers must return no rows for an empty date range';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_sales(
        admin_id, DATE '2025-08-01', DATE '2025-08-31', 10
    );
    IF report_count <> 0 THEN
        RAISE EXCEPTION 'Top Sales must return no rows for an empty date range';
    END IF;

    SELECT COUNT(*) INTO report_count
    FROM public.report_top_sales(
        admin_id, DATE '2025-06-15', DATE '2025-06-15', 10
    );
    IF report_count <> 1 THEN
        RAISE EXCEPTION 'Top Sales must include the exact start/end date boundary';
    END IF;

    SELECT * INTO result_row
    FROM public.report_top_products(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 2
    )
    WHERE report_rank = 1;
    IF result_row.product_id <> 'Q1421'
       OR result_row.quantity_sold <> 6.00 THEN
        RAISE EXCEPTION 'Top Product tie was not broken by product ID: %',
            row_to_json(result_row);
    END IF;

    SELECT * INTO result_row
    FROM public.report_top_products(
        admin_id, DATE '2025-06-01', DATE '2025-06-30', 10
    )
    WHERE product_id = 'Q1422';
    IF result_row.product_status <> 'Inactive'
       OR result_row.quantity_sold <> 6.00 THEN
        RAISE EXCEPTION 'Top Products filtered or lost the product status';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_top_sales(
            limited_user_id, DATE '2025-06-01', DATE '2025-06-30', 2
        );
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'User without Top Sales right was allowed to run that report';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_top_products(
            admin_id, DATE '2025-06-30', DATE '2025-06-01', 2
        );
    EXCEPTION WHEN invalid_parameter_value THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Top report accepted an inverted date range';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM 1
        FROM public.report_top_customers(
            admin_id, DATE '2025-06-01', DATE '2025-06-30', 0
        );
    EXCEPTION WHEN invalid_parameter_value THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'Top report accepted a non-positive N';
    END IF;

    IF has_function_privilege(
           'anon', 'public.report_employee_master_list(bigint,date)', 'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated', 'public.report_employee_job_history(bigint)', 'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated', 'public.report_top_sales(bigint,date,date,integer)', 'EXECUTE'
       )
       OR NOT has_function_privilege(
           'service_role', 'public.report_top_sales(bigint,date,date,integer)', 'EXECUTE'
       )
       OR has_table_privilege('authenticated', 'public."EMPLOYEE"', 'SELECT')
       OR has_table_privilege('authenticated', 'public."JOBHISTORY"', 'SELECT')
       OR has_table_privilege('authenticated', 'public."SALES"', 'SELECT')
       OR has_table_privilege('authenticated', 'public."SALESDETAIL"', 'SELECT') THEN
        RAISE EXCEPTION 'Report functions or protected table ACLs violate server-side access';
    END IF;
END;
$verification$;

SET ROLE service_role;
SELECT COUNT(*) AS service_role_active_employee_count
FROM public.report_active_employees(
    (SELECT id FROM public.app_user WHERE email = 'reports.admin@example.invalid'),
    DATE '2026-12-08'
)
WHERE employee_id = 'Z1421';
RESET ROLE;

ROLLBACK;
