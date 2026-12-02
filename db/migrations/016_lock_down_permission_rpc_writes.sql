DO $preflight$
DECLARE
    app_user_id_type TEXT;
    permission_user_id_type TEXT;
    permission_granted_by_type TEXT;
    permission_right_id_type TEXT;
    app_user_role_id_type TEXT;
    role_id_type TEXT;
    module_id_type TEXT;
    rights_module_id_type TEXT;
    rights_id_type TEXT;
    column_name TEXT;
BEGIN
    IF to_regclass('public.app_user') IS NULL
        OR to_regclass('public.role') IS NULL
        OR to_regclass('public.module') IS NULL
        OR to_regclass('public.rights') IS NULL
        OR to_regclass('public.user_permission') IS NULL THEN
        RAISE EXCEPTION 'Migration 016 requires the HOPE user, role, rights, module, and permission tables';
    END IF;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO permission_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.user_permission'::regclass
      AND attribute.attname = 'user_id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO permission_granted_by_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.user_permission'::regclass
      AND attribute.attname = 'granted_by'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO permission_right_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.user_permission'::regclass
      AND attribute.attname = 'right_id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_role_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'role_id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO role_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.role'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO module_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.module'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO rights_module_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.rights'::regclass
      AND attribute.attname = 'module_id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO rights_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.rights'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    IF app_user_id_type IS NULL
        OR permission_user_id_type IS NULL
        OR permission_granted_by_type IS NULL
        OR permission_right_id_type IS NULL
        OR app_user_role_id_type IS NULL
        OR role_id_type IS NULL
        OR module_id_type IS NULL
        OR rights_module_id_type IS NULL
        OR rights_id_type IS NULL
        OR app_user_id_type NOT IN ('uuid', 'bigint')
        OR permission_user_id_type IS DISTINCT FROM app_user_id_type
        OR permission_granted_by_type IS DISTINCT FROM app_user_id_type
        OR permission_right_id_type IS DISTINCT FROM 'bigint'
        OR rights_id_type IS DISTINCT FROM permission_right_id_type
        OR app_user_role_id_type IS DISTINCT FROM role_id_type
        OR rights_module_id_type IS DISTINCT FROM module_id_type THEN
        RAISE EXCEPTION
            'Migration 016 requires matching app_user/user_permission ID types, BIGINT right IDs, and matching role/module foreign-key types (found %, %, %, %, %, %, %, %, %)',
            app_user_id_type, permission_user_id_type, permission_granted_by_type,
            permission_right_id_type, app_user_role_id_type, role_id_type,
            rights_id_type, rights_module_id_type, module_id_type;
    END IF;

    FOREACH column_name IN ARRAY ARRAY[
        'email', 'status', 'approval_status', 'is_blocked'
    ] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.app_user'::regclass
              AND attribute.attname = column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION 'Migration 016 requires public.app_user.%', column_name;
        END IF;
    END LOOP;

    FOREACH column_name IN ARRAY ARRAY['id', 'name', 'status', 'description'] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.role'::regclass
              AND attribute.attname = column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION 'Migration 016 requires public.role.%', column_name;
        END IF;
    END LOOP;

    FOREACH column_name IN ARRAY ARRAY['id', 'code', 'name', 'status'] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.module'::regclass
              AND attribute.attname = column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION 'Migration 016 requires public.module.%', column_name;
        END IF;
    END LOOP;

    FOREACH column_name IN ARRAY ARRAY['id', 'module_id', 'code', 'status'] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.rights'::regclass
              AND attribute.attname = column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION 'Migration 016 requires public.rights.%', column_name;
        END IF;
    END LOOP;

    FOREACH column_name IN ARRAY ARRAY[
        'status', 'granted_by', 'granted_at', 'stamp', 'user_id', 'right_id'
    ] LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.user_permission'::regclass
              AND attribute.attname = column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION 'Migration 016 requires public.user_permission.%', column_name;
        END IF;
    END LOOP;

    IF to_regclass('public.v_user_effective_rights') IS NOT NULL
        AND (
            SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.v_user_effective_rights'::regclass
              AND attribute.attname = 'user_id'
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) IS DISTINCT FROM app_user_id_type THEN
        RAISE EXCEPTION
            'Migration 016 will not change v_user_effective_rights.user_id type; reconcile the view and dependent objects with app_user.id first';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger
        WHERE trigger.tgrelid = 'public.user_permission'::regclass
          AND trigger.tgname = 'trg_user_permission_actor_stamp'
          AND trigger.tgfoid = to_regprocedure('public.enforce_user_permission_actor()')
          AND NOT trigger.tgisinternal
          AND trigger.tgenabled IN ('O', 'A')
    ) THEN
        RAISE EXCEPTION
            'Migration 016 requires the enabled trg_user_permission_actor_stamp trigger; DBA must reconcile live trigger definitions first';
    END IF;
END;
$preflight$;

CREATE OR REPLACE VIEW public.v_user_effective_rights AS
SELECT account.id AS user_id,
       account.email AS user_email,
       account.is_blocked,
       module.code AS module_code,
       module.name AS module_name,
       permission_right.code AS right_code,
       CASE
           WHEN account.is_blocked IS DISTINCT FROM FALSE THEN FALSE
           WHEN account.approval_status IS DISTINCT FROM 'Approved' THEN FALSE
           WHEN account_role.name = 'Superadmin' THEN TRUE
           ELSE COALESCE(user_permission.status = 'Active', FALSE)
       END AS granted,
       account.approval_status
FROM public.app_user AS account
JOIN public.role AS account_role
    ON account_role.id = account.role_id
   AND account_role.status = 'Active'
CROSS JOIN public.module AS module
JOIN public.rights AS permission_right
    ON permission_right.module_id = module.id
   AND permission_right.status = 'Active'
LEFT JOIN public.user_permission AS user_permission
    ON user_permission.user_id = account.id
   AND user_permission.right_id = permission_right.id
WHERE account.status = 'Active'
  AND module.status = 'Active';

COMMENT ON VIEW public.v_user_effective_rights IS
    'Only Active, Approved, unblocked Superadmins receive active rights implicitly; Admins and Users require active explicit grants. Pending, rejected, inactive, or blocked accounts are denied.';
COMMENT ON TABLE public.role IS
    'Account role catalogue. Only eligible Superadmins receive all active rights implicitly.';

CREATE OR REPLACE FUNCTION public.enforce_user_permission_actor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $trigger$
DECLARE
    actor_id public.app_user.id%TYPE;
    actor_id_text TEXT;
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
    actor_id_text := NULLIF(current_setting('app.user_id', TRUE), '');
    IF actor_id_text IS NULL THEN
        RAISE EXCEPTION 'app.user_id must be set by the authenticated server before changing permissions'
            USING ERRCODE = '42501';
    END IF;

    SELECT account.id, account_role.name, account.status,
           account.approval_status, account.is_blocked, account.email
    INTO actor_id, actor_role, actor_status, actor_approval_status,
         actor_blocked, actor_email
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
     AND account_role.status = 'Active'
    WHERE account.id::TEXT = actor_id_text
    FOR SHARE OF account;

    IF actor_role NOT IN ('Superadmin', 'Admin')
        OR actor_status IS DISTINCT FROM 'Active'
        OR actor_approval_status IS DISTINCT FROM 'Approved'
        OR actor_blocked IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION 'Only an eligible Admin or Superadmin may change permissions'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Permissions cannot be physically deleted; set status = Inactive'
            USING ERRCODE = '42501';
    END IF;

    SELECT account_role.name, account.status, account.approval_status,
           account.is_blocked
    INTO target_role, target_status, target_approval_status, target_blocked
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
     AND account_role.status = 'Active'
    WHERE account.id = NEW.user_id
    FOR SHARE OF account;

    IF target_role NOT IN ('Superadmin', 'Admin', 'User')
        OR target_status IS DISTINCT FROM 'Active'
        OR target_approval_status IS DISTINCT FROM 'Approved'
        OR target_blocked IS DISTINCT FROM FALSE
        OR (actor_role = 'Admin' AND target_role IS DISTINCT FROM 'User') THEN
        RAISE EXCEPTION 'The actor or target account is not eligible for this rights change'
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
$trigger$;

ALTER FUNCTION public.enforce_user_permission_actor() OWNER TO postgres;

DO $rpc$
DECLARE
    id_type TEXT;
    function_signature TEXT;
    obsolete_signature TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    IF id_type NOT IN ('uuid', 'bigint') THEN
        RAISE EXCEPTION 'Migration 016 supports UUID or BIGINT app_user IDs only';
    END IF;

    function_signature := format(
        'public.manage_user_permissions(%s, %s, bigint[])',
        id_type, id_type
    );
    obsolete_signature := CASE id_type
        WHEN 'uuid' THEN 'public.manage_user_permissions(bigint,bigint,bigint[])'
        ELSE 'public.manage_user_permissions(uuid,uuid,bigint[])'
    END;

    IF to_regprocedure(obsolete_signature) IS NOT NULL THEN
        EXECUTE format('DROP FUNCTION %s', obsolete_signature);
    END IF;

    EXECUTE replace($function$
        CREATE OR REPLACE FUNCTION public.manage_user_permissions(
            p_actor_id __ID_TYPE__,
            p_target_user_id __ID_TYPE__,
            p_right_ids BIGINT[]
        )
        RETURNS INTEGER
        LANGUAGE plpgsql
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            requested_count INTEGER;
            changed_count INTEGER := 0;
            affected_count INTEGER;
            actor_role TEXT;
            target_role TEXT;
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

            PERFORM 1
            FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id
            FOR UPDATE;

            PERFORM set_config('app.user_id', p_actor_id::TEXT, TRUE);

            SELECT account_role.name
            INTO actor_role
            FROM public.app_user AS actor
            JOIN public.role AS account_role
              ON account_role.id = actor.role_id
             AND account_role.name IN ('Superadmin', 'Admin')
             AND account_role.status = 'Active'
            WHERE actor.id = p_actor_id
              AND actor.status = 'Active'
              AND actor.approval_status = 'Approved'
              AND actor.is_blocked = FALSE;

            IF actor_role IS NULL THEN
                RAISE EXCEPTION 'Only an eligible Admin or Superadmin may change permissions'
                    USING ERRCODE = '42501';
            END IF;

            SELECT account_role.name
            INTO target_role
            FROM public.app_user AS target
            JOIN public.role AS account_role
              ON account_role.id = target.role_id
             AND account_role.name IN ('Superadmin', 'Admin', 'User')
             AND account_role.status = 'Active'
            WHERE target.id = p_target_user_id
              AND target.status = 'Active'
              AND target.approval_status = 'Approved'
              AND target.is_blocked = FALSE;

            IF target_role IS NULL
                OR (actor_role = 'Admin' AND target_role IS DISTINCT FROM 'User') THEN
                RAISE EXCEPTION 'The actor or target account is not eligible for this rights change'
                    USING ERRCODE = '42501';
            END IF;

            IF EXISTS (
                SELECT permission.right_id
                FROM public.user_permission AS permission
                WHERE permission.user_id = p_target_user_id
                GROUP BY permission.right_id
                HAVING COUNT(*) > 1
            ) THEN
                RAISE EXCEPTION 'Duplicate permission history rows require DBA review before rights can be changed'
                    USING ERRCODE = '23505';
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
        $body$;
    $function$, '__ID_TYPE__', id_type);

    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', function_signature);
    EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER', function_signature);
    EXECUTE format(
        'ALTER FUNCTION %s SET search_path = pg_catalog, public',
        function_signature
    );
    EXECUTE format(
        'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',
        function_signature
    );
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', function_signature);
    EXECUTE format(
        'COMMENT ON FUNCTION %s IS %L',
        function_signature,
        'Atomically reconciles rights for eligible accounts under the Superadmin-to-any-role and Admin-to-User matrix. The fixed-search-path SECURITY DEFINER RPC is callable only by service_role; direct table writes are revoked.'
    );
END;
$rpc$;

ALTER FUNCTION public.enforce_user_permission_actor()
    SECURITY DEFINER;
ALTER FUNCTION public.enforce_user_permission_actor()
    SET search_path = pg_catalog, public;

REVOKE ALL PRIVILEGES ON TABLE public.user_permission
    FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.user_permission TO service_role;

COMMENT ON FUNCTION public.enforce_user_permission_actor() IS
    'Enforces eligible actor and target states; Superadmins may manage any eligible role and Admins may manage eligible Users only. Physical permission deletes are rejected.';
COMMENT ON TABLE public.user_permission IS
    'Direct API access is disabled. Permission changes must pass through the authorized server-side manage_user_permissions RPC.';
COMMENT ON COLUMN public.user_permission.granted_by IS
    'Eligible Admin or Superadmin who most recently granted or restored this permission.';

UPDATE public.role
SET description = 'Requires explicit rights; may grant or revoke rights only for eligible User accounts.'
WHERE name = 'Admin'
  AND status = 'Active';
