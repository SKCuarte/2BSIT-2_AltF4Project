DO $preflight$
DECLARE
    conflict_details TEXT;
BEGIN
    SELECT string_agg(
        format(
            'employee_id=%s effective_date=%s job_ids=%s',
            conflicts.employee_id,
            conflicts.effective_date,
            conflicts.job_ids
        ),
        E'\n'
        ORDER BY conflicts.employee_id, conflicts.effective_date
    )
    INTO conflict_details
    FROM (
        SELECT
            history.employee_id,
            history.effective_date,
            string_agg(history.job_id, ', ' ORDER BY history.job_id) AS job_ids
        FROM public."JOBHISTORY" AS history
        WHERE history.status = 'Active'
        GROUP BY history.employee_id, history.effective_date
        HAVING COUNT(*) > 1
    ) AS conflicts;

    IF conflict_details IS NOT NULL THEN
        RAISE EXCEPTION 'Cannot enforce unique active JOBHISTORY effective dates while conflicts exist'
            USING DETAIL = conflict_details,
                  HINT = 'Review the affected history with the data owner, preserve all rows, and resolve approved superseded assignments before retrying migration 036.';
    END IF;
END;
$preflight$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_jobhistory_active_employee_effective_date
    ON public."JOBHISTORY" (employee_id, effective_date)
    WHERE status = 'Active';

COMMENT ON INDEX public.uq_jobhistory_active_employee_effective_date IS
    'Allows at most one Active JOBHISTORY row per employee and effective date; Inactive history rows remain preserved and do not participate.';
