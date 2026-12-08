CREATE OR REPLACE FUNCTION public.employee_current_job(
    p_as_of_date DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
    employee_id VARCHAR(5),
    employee_name TEXT,
    job_title VARCHAR(20),
    department_name VARCHAR(20),
    effective_date DATE
)
LANGUAGE SQL
STABLE
SECURITY INVOKER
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
        assignment.job_title,
        assignment.department_name,
        assignment.effective_date
    FROM public."EMPLOYEE" AS employee
    LEFT JOIN LATERAL (
        SELECT
            job.job_title,
            department.department_name,
            history.effective_date
        FROM public."JOBHISTORY" AS history
        JOIN public."JOB" AS job
            ON job.job_id = history.job_id
           AND job.status = 'Active'
        JOIN public."DEPARTMENT" AS department
            ON department.department_id = history.department_id
           AND department.status = 'Active'
        WHERE history.employee_id = employee.employee_id
          AND history.status = 'Active'
          AND history.effective_date >= employee.hire_date
          AND history.effective_date <= p_as_of_date
        ORDER BY
            history.effective_date DESC,
            history.job_id ASC,
            history.department_id ASC
        LIMIT 1
    ) AS assignment ON TRUE
    WHERE employee.status = 'Active'
      AND employee.hire_date <= p_as_of_date
      AND (employee.sep_date IS NULL OR employee.sep_date >= p_as_of_date)
    ORDER BY employee.employee_id;
$function$;

REVOKE ALL ON FUNCTION public.employee_current_job(DATE)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.employee_current_job(DATE)
    TO service_role;

COMMENT ON FUNCTION public.employee_current_job(DATE) IS
    'Returns employees active on the requested date and their latest eligible active job assignment; employees without one have NULL job, department, and effective date.';
