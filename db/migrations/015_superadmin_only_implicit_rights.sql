CREATE OR REPLACE VIEW public.v_user_effective_rights AS
SELECT account.id AS user_id,
       account.email AS user_email,
       account.is_blocked,
       module.code AS module_code,
       module.name AS module_name,
       permission_right.code AS right_code,
       CASE
           WHEN account.is_blocked THEN FALSE
           WHEN account.approval_status <> 'Approved' THEN FALSE
           WHEN account_role.name = 'Superadmin' THEN TRUE
           ELSE COALESCE(user_permission.status = 'Active', FALSE)
       END AS granted,
       account.approval_status
FROM public.app_user account
JOIN public.role account_role
    ON account_role.id = account.role_id AND account_role.status = 'Active'
CROSS JOIN public.module module
JOIN public.rights permission_right
    ON permission_right.module_id = module.id AND permission_right.status = 'Active'
LEFT JOIN public.user_permission
    ON user_permission.user_id = account.id
   AND user_permission.right_id = permission_right.id
WHERE account.status = 'Active' AND module.status = 'Active';

COMMENT ON VIEW public.v_user_effective_rights IS
    'Only active, approved, unblocked Superadmins receive active rights implicitly; Admins and Users require active explicit grants. Pending, rejected, inactive, or blocked accounts are denied.';
COMMENT ON TABLE public.role IS
    'Account role catalogue. Only Superadmin receives all active rights implicitly.';

CREATE OR REPLACE FUNCTION public.enforce_user_permission_actor()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    actor_id BIGINT;
    actor_role TEXT;
    actor_status TEXT;
    actor_approval_status TEXT;
    actor_blocked BOOLEAN;
    actor_email TEXT;
    target_role TEXT;
    target_status TEXT;
    target_approval_status TEXT;
    target_blocked BOOLEAN;
    action_name TEXT;
BEGIN
    actor_id := NULLIF(current_setting('app.user_id', TRUE), '')::BIGINT;
    IF actor_id IS NULL THEN
        RAISE EXCEPTION 'app.user_id must be set by the authenticated server before changing permissions'
            USING ERRCODE = '42501';
    END IF;

    SELECT account_role.name, account.status, account.approval_status,
           account.is_blocked, account.email
    INTO actor_role, actor_status, actor_approval_status, actor_blocked, actor_email
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
     AND account_role.status = 'Active'
    WHERE account.id = actor_id
    FOR SHARE OF account;

    IF actor_role IS DISTINCT FROM 'Superadmin'
        OR actor_status IS DISTINCT FROM 'Active'
        OR actor_approval_status IS DISTINCT FROM 'Approved'
        OR actor_blocked IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION 'Only an active, unblocked, approved Superadmin may change permissions'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Permissions cannot be physically deleted; set status = Inactive'
            USING ERRCODE = '42501';
    END IF;

    SELECT account_role.name, account.status, account.approval_status, account.is_blocked
    INTO target_role, target_status, target_approval_status, target_blocked
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
     AND account_role.status = 'Active'
    WHERE account.id = NEW.user_id
    FOR SHARE OF account;

    IF target_role NOT IN ('Admin', 'User')
        OR target_status IS DISTINCT FROM 'Active'
        OR target_approval_status IS DISTINCT FROM 'Approved'
        OR target_blocked IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION 'Rights assignments require an active, approved, unblocked Admin or User account'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'Active' THEN
            RAISE EXCEPTION 'Create a permission as Active; use a status update to revoke or restore it';
        END IF;
        NEW.granted_by := actor_id;
        NEW.granted_at := CURRENT_TIMESTAMP;
        action_name := 'CREATED';
    ELSE
        IF (NEW.user_id, NEW.right_id) IS DISTINCT FROM (OLD.user_id, OLD.right_id) THEN
            RAISE EXCEPTION 'Permission key columns are immutable';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status THEN
            IF NEW.status = 'Active' THEN
                NEW.granted_by := actor_id;
                NEW.granted_at := CURRENT_TIMESTAMP;
                action_name := 'RESTORED';
            ELSE
                NEW.granted_by := OLD.granted_by;
                NEW.granted_at := OLD.granted_at;
                action_name := 'DELETED';
            END IF;
        ELSE
            IF NEW.granted_by IS DISTINCT FROM OLD.granted_by
                OR NEW.granted_at IS DISTINCT FROM OLD.granted_at THEN
                RAISE EXCEPTION 'Grant actor and time change only when a permission is granted or restored';
            END IF;
            action_name := 'EDITED';
        END IF;
    END IF;

    NEW.stamp := action_name || ' ' || actor_email || ' ' ||
        to_char(CURRENT_TIMESTAMP, 'YYYY-MM-DD FMHH12:MI AM');
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_user_permissions(
    p_actor_id BIGINT,
    p_target_user_id BIGINT,
    p_right_ids BIGINT[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    requested_count INTEGER;
    changed_count INTEGER := 0;
    affected_count INTEGER;
BEGIN
    IF p_actor_id IS NULL OR p_target_user_id IS NULL OR p_right_ids IS NULL
        OR cardinality(p_right_ids) > 36
        OR EXISTS (
            SELECT requested.right_id
            FROM unnest(p_right_ids) AS requested(right_id)
            GROUP BY requested.right_id
            HAVING COUNT(*) > 1
        ) THEN
        RAISE EXCEPTION 'Invalid rights change request'
            USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('app.user_id', p_actor_id::TEXT, TRUE);

    PERFORM 1
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name = 'Superadmin'
     AND actor_role.status = 'Active'
    WHERE actor.id = p_actor_id
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR SHARE OF actor;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Only an active, unblocked, approved Superadmin may change permissions'
            USING ERRCODE = '42501';
    END IF;

    PERFORM 1
    FROM public.app_user AS target
    JOIN public.role AS target_role
      ON target_role.id = target.role_id
     AND target_role.name IN ('Admin', 'User')
     AND target_role.status = 'Active'
    WHERE target.id = p_target_user_id
      AND target.status = 'Active'
      AND target.approval_status = 'Approved'
      AND target.is_blocked = FALSE
    FOR UPDATE OF target;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Rights assignments require an active, approved, unblocked Admin or User account'
            USING ERRCODE = '42501';
    END IF;

    SELECT COUNT(*)::INTEGER
    INTO requested_count
    FROM unnest(p_right_ids) AS requested(right_id)
    JOIN public.rights AS permission_right
      ON permission_right.id = requested.right_id
     AND permission_right.status = 'Active'
    JOIN public.module AS module
      ON module.id = permission_right.module_id
     AND module.status = 'Active';

    IF requested_count <> cardinality(p_right_ids) THEN
        RAISE EXCEPTION 'Rights must belong to the active catalogue'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.user_permission
    SET status = 'Inactive'
    WHERE user_id = p_target_user_id
      AND status = 'Active'
      AND NOT (right_id = ANY(p_right_ids));
    GET DIAGNOSTICS affected_count = ROW_COUNT;
    changed_count := changed_count + affected_count;

    UPDATE public.user_permission
    SET status = 'Active'
    WHERE user_id = p_target_user_id
      AND status = 'Inactive'
      AND right_id = ANY(p_right_ids);
    GET DIAGNOSTICS affected_count = ROW_COUNT;
    changed_count := changed_count + affected_count;

    INSERT INTO public.user_permission (user_id, right_id, granted_by)
    SELECT p_target_user_id, requested.right_id, p_actor_id
    FROM unnest(p_right_ids) AS requested(right_id)
    WHERE NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS existing
        WHERE existing.user_id = p_target_user_id
          AND existing.right_id = requested.right_id
    );
    GET DIAGNOSTICS affected_count = ROW_COUNT;
    changed_count := changed_count + affected_count;

    RETURN changed_count;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_user_permissions(BIGINT, BIGINT, BIGINT[])
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_user_permissions(BIGINT, BIGINT, BIGINT[])
    TO service_role;

COMMENT ON FUNCTION public.enforce_user_permission_actor() IS
    'Requires an active, unblocked, approved Superadmin actor and limits assignments to active, approved, unblocked Admin or User accounts.';
COMMENT ON FUNCTION public.manage_user_permissions(BIGINT, BIGINT, BIGINT[]) IS
    'Atomically reconciles an eligible Admin or User rights selection; callable only by the server-side service_role and guarded by the permission trigger.';
COMMENT ON COLUMN public.user_permission.granted_by IS
    'Active, approved, unblocked Superadmin who most recently granted or restored this permission.';

UPDATE public.role
SET description = 'Requires explicit rights; only active Superadmins may grant or revoke rights.'
WHERE name = 'Admin'
  AND status = 'Active'
  AND description = 'Manages User accounts; only active Superadmins may grant or revoke rights.';
