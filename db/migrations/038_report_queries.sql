CREATE FUNCTION public._assert_report_right(
    p_actor_user_id BIGINT,
    p_right_code TEXT
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    IF p_actor_user_id IS NULL
       OR p_right_code NOT IN (
           'REPORT_TOP_CUSTOMERS',
           'REPORT_TOP_PRODUCTS',
           'REPORT_ACTIVE_EMPLOYEES',
           'REPORT_ALL_EMPLOYEES',
           'REPORT_EMPLOYEE_JOB_HISTORY',
           'REPORT_TOP_SALES'
       ) THEN
        RAISE EXCEPTION 'Invalid report actor or permission code'
            USING ERRCODE = '42501';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.v_user_effective_rights AS effective_right
        WHERE effective_right.user_id = p_actor_user_id
          AND effective_right.right_code = p_right_code
          AND effective_right.granted
    ) THEN
        RAISE EXCEPTION 'User % is not authorized for report %',
            p_actor_user_id, p_right_code
            USING ERRCODE = '42501';
    END IF;
END;
$function$;

CREATE FUNCTION public._assert_top_report_request(
    p_actor_user_id BIGINT,
    p_right_code TEXT,
    p_start_date DATE,
    p_end_date DATE,
    p_top_n INTEGER,
    p_requires_prices BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_report_right(p_actor_user_id, p_right_code);

    IF p_start_date IS NULL
       OR p_end_date IS NULL
       OR p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Report start and end dates must be non-NULL and start must not follow end'
            USING ERRCODE = '22023';
    END IF;

    IF p_top_n IS NULL OR p_top_n <= 0 THEN
        RAISE EXCEPTION 'Top N must be a positive integer'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public._report_active_sales_lines AS line
        WHERE line.sale_date BETWEEN p_start_date AND p_end_date
          AND line.quantity IS NULL
    ) THEN
        RAISE EXCEPTION 'Top report cannot rank Active sale lines with a NULL quantity'
            USING ERRCODE = '22000';
    END IF;

    IF p_requires_prices AND EXISTS (
        SELECT 1
        FROM public._report_active_sales_lines AS line
        WHERE line.sale_date BETWEEN p_start_date AND p_end_date
          AND line.line_amount IS NULL
    ) THEN
        RAISE EXCEPTION 'Sales value report cannot rank Active sale lines with an unresolved price'
            USING ERRCODE = '22000';
    END IF;
END;
$function$;

CREATE FUNCTION public._employee_report_rows(p_as_of_date DATE)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    first_name VARCHAR(15),
    last_name VARCHAR(15),
    gender CHAR(1),
    birth_date DATE,
    hire_date DATE,
    sep_date DATE,
    status VARCHAR(8),
    stamp VARCHAR(80),
    job_title VARCHAR(20),
    department_name VARCHAR(20),
    job_effective_date DATE
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
    SELECT
        employee.employee_id,
        NULLIF(
            concat_ws(
                ' ',
                NULLIF(btrim(employee.first_name), ''),
                NULLIF(btrim(employee.last_name), '')
            ),
            ''
        ) AS employee_name,
        employee.first_name,
        employee.last_name,
        employee.gender,
        employee.birth_date,
        employee.hire_date,
        employee.sep_date,
        employee.status,
        employee.stamp,
        current_job.job_title,
        current_job.department_name,
        current_job.effective_date
    FROM public."EMPLOYEE" AS employee
    LEFT JOIN LATERAL public.employee_current_job(p_as_of_date) AS current_job
      ON current_job.employee_id = employee.employee_id
$function$;

CREATE VIEW public._report_active_sales_lines
WITH (security_invoker = true)
AS
SELECT
    sale.sale_id,
    sale.sale_date,
    sale.customer_id,
    customer.customer_name,
    customer.status AS customer_status,
    line.product_id,
    product.product_name,
    product.status AS product_status,
    line.quantity,
    line.line_amount
FROM public.sales_line_amounts AS line
JOIN public."SALES" AS sale
  ON sale.sale_id = line.sale_id
JOIN public."PRODUCT" AS product
  ON product.product_id = line.product_id
LEFT JOIN public."CUSTOMER" AS customer
  ON customer.customer_id = sale.customer_id
WHERE sale.status = 'Active'
  AND line.sale_line_status = 'Active';

COMMENT ON VIEW public._report_active_sales_lines IS
'Internal report source: Active sales and Active sale details only. Sales value reports reject unresolved line amounts rather than silently omitting them.';

CREATE FUNCTION public.report_employee_master_list(
    p_actor_user_id BIGINT,
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    first_name VARCHAR(15),
    last_name VARCHAR(15),
    gender CHAR(1),
    birth_date DATE,
    hire_date DATE,
    sep_date DATE,
    status VARCHAR(8),
    stamp VARCHAR(80),
    job_title VARCHAR(20),
    department_name VARCHAR(20),
    job_effective_date DATE
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_report_right(
        p_actor_user_id, 'REPORT_ALL_EMPLOYEES'
    );

    IF p_as_of_date IS NULL THEN
        RAISE EXCEPTION 'Employee report as-of date must not be NULL'
            USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT *
    FROM public._employee_report_rows(p_as_of_date)
    ORDER BY employee_id;
END;
$function$;

CREATE FUNCTION public.report_active_employees(
    p_actor_user_id BIGINT,
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    first_name VARCHAR(15),
    last_name VARCHAR(15),
    gender CHAR(1),
    birth_date DATE,
    hire_date DATE,
    sep_date DATE,
    status VARCHAR(8),
    stamp VARCHAR(80),
    job_title VARCHAR(20),
    department_name VARCHAR(20),
    job_effective_date DATE
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_report_right(
        p_actor_user_id, 'REPORT_ACTIVE_EMPLOYEES'
    );

    IF p_as_of_date IS NULL THEN
        RAISE EXCEPTION 'Employee report as-of date must not be NULL'
            USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT directory.*
    FROM public._employee_report_rows(p_as_of_date) AS directory
    WHERE directory.status = 'Active'
    ORDER BY directory.employee_id;
END;
$function$;

CREATE FUNCTION public.report_all_employees(
    p_actor_user_id BIGINT,
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    first_name VARCHAR(15),
    last_name VARCHAR(15),
    gender CHAR(1),
    birth_date DATE,
    hire_date DATE,
    sep_date DATE,
    status VARCHAR(8),
    stamp VARCHAR(80),
    job_title VARCHAR(20),
    department_name VARCHAR(20),
    job_effective_date DATE
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_report_right(
        p_actor_user_id, 'REPORT_ALL_EMPLOYEES'
    );

    IF p_as_of_date IS NULL THEN
        RAISE EXCEPTION 'Employee report as-of date must not be NULL'
            USING ERRCODE = '22023';
    END IF;

    RETURN QUERY
    SELECT *
    FROM public._employee_report_rows(p_as_of_date)
    ORDER BY employee_id;
END;
$function$;

CREATE FUNCTION public.report_employee_job_history(
    p_actor_user_id BIGINT
)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    employee_status VARCHAR(8),
    effective_date DATE,
    job_id VARCHAR(5),
    job_title VARCHAR(20),
    job_status VARCHAR(8),
    department_id VARCHAR(5),
    department_name VARCHAR(20),
    department_status VARCHAR(8),
    salary NUMERIC(10,2),
    history_status VARCHAR(8),
    stamp VARCHAR(80)
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_report_right(
        p_actor_user_id, 'REPORT_EMPLOYEE_JOB_HISTORY'
    );

    RETURN QUERY
    SELECT
        employee.employee_id,
        NULLIF(
            concat_ws(
                ' ',
                NULLIF(btrim(employee.first_name), ''),
                NULLIF(btrim(employee.last_name), '')
            ),
            ''
        ) AS employee_name,
        employee.status AS employee_status,
        history.effective_date,
        job.job_id,
        job.job_title,
        job.status AS job_status,
        department.department_id,
        department.department_name,
        department.status AS department_status,
        history.salary,
        history.status AS history_status,
        history.stamp
    FROM public."JOBHISTORY" AS history
    JOIN public."EMPLOYEE" AS employee
      ON employee.employee_id = history.employee_id
    LEFT JOIN public."JOB" AS job
      ON job.job_id = history.job_id
    LEFT JOIN public."DEPARTMENT" AS department
      ON department.department_id = history.department_id
    ORDER BY
        employee.employee_id,
        history.effective_date,
        history.job_id,
        history.department_id;
END;
$function$;

CREATE FUNCTION public.report_top_customers(
    p_actor_user_id BIGINT,
    p_start_date DATE,
    p_end_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    customer_id VARCHAR(10),
    customer_name VARCHAR(100),
    customer_status VARCHAR(8),
    total_sales_value NUMERIC,
    report_rank INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_top_report_request(
        p_actor_user_id,
        'REPORT_TOP_CUSTOMERS',
        p_start_date,
        p_end_date,
        p_top_n,
        TRUE
    );

    RETURN QUERY
    WITH sale_totals AS (
        SELECT
            line.sale_id,
            line.customer_id,
            line.customer_name,
            line.customer_status,
            ROUND(SUM(line.line_amount), 2) AS sale_total
        FROM public._report_active_sales_lines AS line
        WHERE line.sale_date BETWEEN p_start_date AND p_end_date
          AND line.customer_id IS NOT NULL
        GROUP BY
            line.sale_id,
            line.customer_id,
            line.customer_name,
            line.customer_status
    ),
    customer_totals AS (
        SELECT
            sale.customer_id,
            sale.customer_name,
            sale.customer_status,
            ROUND(SUM(sale.sale_total), 2) AS total_sales_value
        FROM sale_totals AS sale
        GROUP BY
            sale.customer_id,
            sale.customer_name,
            sale.customer_status
    )
    SELECT
        customer_totals.customer_id,
        customer_totals.customer_name,
        customer_totals.customer_status,
        customer_totals.total_sales_value,
        ROW_NUMBER() OVER (
            ORDER BY
                customer_totals.total_sales_value DESC,
                customer_totals.customer_id ASC
        )::INTEGER AS report_rank
    FROM customer_totals
    ORDER BY
        customer_totals.total_sales_value DESC,
        customer_totals.customer_id ASC
    LIMIT p_top_n;
END;
$function$;

CREATE FUNCTION public.report_top_products(
    p_actor_user_id BIGINT,
    p_start_date DATE,
    p_end_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    product_id VARCHAR(6),
    product_name VARCHAR(30),
    product_status VARCHAR(8),
    quantity_sold NUMERIC,
    report_rank INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_top_report_request(
        p_actor_user_id,
        'REPORT_TOP_PRODUCTS',
        p_start_date,
        p_end_date,
        p_top_n,
        FALSE
    );

    RETURN QUERY
    WITH product_totals AS (
        SELECT
            line.product_id,
            line.product_name,
            line.product_status,
            ROUND(SUM(line.quantity), 2) AS quantity_sold
        FROM public._report_active_sales_lines AS line
        WHERE line.sale_date BETWEEN p_start_date AND p_end_date
        GROUP BY
            line.product_id,
            line.product_name,
            line.product_status
    )
    SELECT
        product_totals.product_id,
        product_totals.product_name,
        product_totals.product_status,
        product_totals.quantity_sold,
        ROW_NUMBER() OVER (
            ORDER BY
                product_totals.quantity_sold DESC,
                product_totals.product_id ASC
        )::INTEGER AS report_rank
    FROM product_totals
    ORDER BY
        product_totals.quantity_sold DESC,
        product_totals.product_id ASC
    LIMIT p_top_n;
END;
$function$;

CREATE FUNCTION public.report_top_sales(
    p_actor_user_id BIGINT,
    p_start_date DATE,
    p_end_date DATE,
    p_top_n INTEGER
)
RETURNS TABLE (
    sale_id VARCHAR(8),
    sale_date DATE,
    sale_status VARCHAR(8),
    customer_id VARCHAR(10),
    customer_name VARCHAR(100),
    customer_status VARCHAR(8),
    transaction_total NUMERIC,
    report_rank INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
BEGIN
    PERFORM public._assert_top_report_request(
        p_actor_user_id,
        'REPORT_TOP_SALES',
        p_start_date,
        p_end_date,
        p_top_n,
        TRUE
    );

    RETURN QUERY
    WITH sale_totals AS (
        SELECT
            line.sale_id,
            line.sale_date,
            line.customer_id,
            line.customer_name,
            line.customer_status,
            ROUND(SUM(line.line_amount), 2) AS transaction_total
        FROM public._report_active_sales_lines AS line
        WHERE line.sale_date BETWEEN p_start_date AND p_end_date
        GROUP BY
            line.sale_id,
            line.sale_date,
            line.customer_id,
            line.customer_name,
            line.customer_status
    )
    SELECT
        sale_totals.sale_id,
        sale_totals.sale_date,
        'Active'::VARCHAR(8) AS sale_status,
        sale_totals.customer_id,
        sale_totals.customer_name,
        sale_totals.customer_status,
        sale_totals.transaction_total,
        ROW_NUMBER() OVER (
            ORDER BY
                sale_totals.transaction_total DESC,
                sale_totals.sale_id ASC
        )::INTEGER AS report_rank
    FROM sale_totals
    ORDER BY
        sale_totals.transaction_total DESC,
        sale_totals.sale_id ASC
    LIMIT p_top_n;
END;
$function$;

REVOKE ALL ON FUNCTION public._assert_report_right(BIGINT, TEXT)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._assert_top_report_request(
    BIGINT, TEXT, DATE, DATE, INTEGER, BOOLEAN
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public._employee_report_rows(DATE)
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public._report_active_sales_lines
    FROM PUBLIC, anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.report_employee_master_list(BIGINT, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_active_employees(BIGINT, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_all_employees(BIGINT, DATE)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_employee_job_history(BIGINT)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_top_customers(BIGINT, DATE, DATE, INTEGER)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_top_products(BIGINT, DATE, DATE, INTEGER)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.report_top_sales(BIGINT, DATE, DATE, INTEGER)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.report_employee_master_list(BIGINT, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_active_employees(BIGINT, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_all_employees(BIGINT, DATE)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_employee_job_history(BIGINT)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_top_customers(BIGINT, DATE, DATE, INTEGER)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_top_products(BIGINT, DATE, DATE, INTEGER)
    TO service_role;
GRANT EXECUTE ON FUNCTION public.report_top_sales(BIGINT, DATE, DATE, INTEGER)
    TO service_role;

COMMENT ON FUNCTION public.report_employee_master_list(BIGINT, DATE) IS
'Returns all employee fields and their current eligible job/department as of p_as_of_date. Requires REPORT_ALL_EMPLOYEES; pass the authenticated account''s app_user.id from trusted server code.';
COMMENT ON FUNCTION public.report_active_employees(BIGINT, DATE) IS
'Returns employees whose EMPLOYEE.status is Active, including records with a past sep_date. Requires REPORT_ACTIVE_EMPLOYEES.';
COMMENT ON FUNCTION public.report_all_employees(BIGINT, DATE) IS
'Returns Active and Inactive employees with status and stamp. Requires REPORT_ALL_EMPLOYEES.';
COMMENT ON FUNCTION public.report_employee_job_history(BIGINT) IS
'Returns every effective-dated job-history row, including inactive and future rows. Requires REPORT_EMPLOYEE_JOB_HISTORY.';
COMMENT ON FUNCTION public.report_top_customers(BIGINT, DATE, DATE, INTEGER) IS
'Ranks customers by inclusive date-range sales value from Active sales and Active sale details; raises if an eligible line has unresolved price.';
COMMENT ON FUNCTION public.report_top_products(BIGINT, DATE, DATE, INTEGER) IS
'Ranks products by inclusive date-range quantity from Active sales and Active sale details.';
COMMENT ON FUNCTION public.report_top_sales(BIGINT, DATE, DATE, INTEGER) IS
'Ranks sales by inclusive date-range transaction total from Active sales and Active sale details; raises if an eligible line has unresolved price.';
