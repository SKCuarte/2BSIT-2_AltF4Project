DO $preflight$
DECLARE
    app_user_id_type TEXT;
    module_id_type TEXT;
BEGIN
    IF pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL THEN
        RAISE EXCEPTION
            'Module access requires app_user, role, module, rights, and user_permission';
    END IF;

    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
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

    IF app_user_id_type NOT IN ('bigint', 'uuid')
        OR module_id_type <> 'bigint'
        OR pg_catalog.to_regprocedure(
            'public.manage_user_permissions_managed_roles(' ||
            app_user_id_type || ',' || app_user_id_type || ',bigint[])'
        ) IS NULL THEN
        RAISE EXCEPTION
            'Module access requires supported user/module IDs and the managed rights RPC';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.module
        WHERE sort_order = 6 AND code <> 'DEPARTMENT'
    ) OR EXISTS (
        SELECT 1
        FROM public.module
        WHERE code = 'DEPARTMENT'
          AND (name <> 'Departments' OR sort_order <> 6)
    ) THEN
        RAISE EXCEPTION
            'Module access requires sort order 6 to be available for the Department module';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM public.rights AS permission
        JOIN public.module AS module ON module.id = permission.module_id
        WHERE permission.code IN (
            'DEPARTMENT_ADD', 'DEPARTMENT_EDIT', 'DEPARTMENT_DELETE'
        )
          AND permission.action IN (
            'ADD_DEPARTMENT', 'EDIT_DEPARTMENT', 'DELETE_DEPARTMENT'
        )
          AND module.code IN ('HR', 'DEPARTMENT')
    ) <> 3 THEN
        RAISE EXCEPTION
            'Module access requires the three existing Department action rights';
    END IF;
END;
$preflight$;

INSERT INTO public.module (code, name, sort_order)
VALUES ('DEPARTMENT', 'Departments', 6)
ON CONFLICT (code) DO NOTHING;

UPDATE public.rights AS permission
SET module_id = module.id,
    sort_order = CASE permission.code
        WHEN 'DEPARTMENT_ADD' THEN 1
        WHEN 'DEPARTMENT_EDIT' THEN 2
        WHEN 'DEPARTMENT_DELETE' THEN 3
    END
FROM public.module AS module
WHERE module.code = 'DEPARTMENT'
  AND permission.code IN (
      'DEPARTMENT_ADD', 'DEPARTMENT_EDIT', 'DEPARTMENT_DELETE'
  );

DO $schema$
DECLARE
    app_user_id_type TEXT;
    module_id_type TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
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

    EXECUTE pg_catalog.format(
        'CREATE TABLE IF NOT EXISTS public.user_module_access (
            user_id %s NOT NULL REFERENCES public.app_user(id) ON DELETE RESTRICT,
            module_id %s NOT NULL REFERENCES public.module(id) ON DELETE RESTRICT,
            granted_by %s NOT NULL REFERENCES public.app_user(id) ON DELETE RESTRICT,
            granted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            status VARCHAR(8) NOT NULL DEFAULT ''Active''
                CHECK (status IN (''Active'', ''Inactive'')),
            stamp VARCHAR(80) NOT NULL DEFAULT
                (''CREATED system '' || pg_catalog.to_char(CURRENT_TIMESTAMP, ''YYYY-MM-DD FMHH12:MI AM'')),
            PRIMARY KEY (user_id, module_id)
        )',
        app_user_id_type, module_id_type, app_user_id_type
    );
END;
$schema$;

ALTER TABLE public.user_module_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL PRIVILEGES ON TABLE public.user_module_access
    FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.user_module_access TO service_role;

CREATE INDEX IF NOT EXISTS idx_user_module_access_module
    ON public.user_module_access(module_id);

COMMENT ON TABLE public.user_module_access IS
    'Explicit module visibility grants for Users. Revoke and restore by status; action permissions remain in user_permission.';
COMMENT ON COLUMN public.user_module_access.stamp IS
    'Latest module-access grant, revoke, or restore action and acting account.';

CREATE OR REPLACE FUNCTION public.enforce_user_module_access_actor()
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
        RAISE EXCEPTION 'app.user_id must be set by the authenticated server before changing module access'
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
        RAISE EXCEPTION 'Only an eligible Admin or Superadmin may change module access'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Module access cannot be physically deleted; set status = Inactive'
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

    IF target_role IS DISTINCT FROM 'User'
        OR target_status IS DISTINCT FROM 'Active'
        OR target_approval_status IS DISTINCT FROM 'Approved'
        OR target_blocked IS DISTINCT FROM FALSE THEN
        RAISE EXCEPTION 'Module access requires an eligible User target'
            USING ERRCODE = '42501';
    END IF;

    IF NEW.status = 'Active' AND NOT EXISTS (
        SELECT 1
        FROM public.module
        WHERE id = NEW.module_id AND status = 'Active'
    ) THEN
        RAISE EXCEPTION 'Module access must belong to the active catalogue'
            USING ERRCODE = '22023';
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'Active' THEN
            RAISE EXCEPTION 'Create module access as Active; use a status update to revoke or restore it';
        END IF;
        NEW.granted_by := actor_id;
        NEW.granted_at := CURRENT_TIMESTAMP;
        action_name := 'CREATED';
    ELSE
        IF (NEW.user_id, NEW.module_id) IS DISTINCT FROM
            (OLD.user_id, OLD.module_id) THEN
            RAISE EXCEPTION 'Module access key columns are immutable';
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
                RAISE EXCEPTION 'Grant actor and time change only when module access is granted or restored';
            END IF;
            action_name := 'EDITED';
        END IF;
    END IF;

    NEW.stamp := action_name || ' ' || actor_email || ' ' ||
        pg_catalog.to_char(CURRENT_TIMESTAMP, 'YYYY-MM-DD FMHH12:MI AM');
    RETURN NEW;
END;
$trigger$;

ALTER FUNCTION public.enforce_user_module_access_actor() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_user_module_access_actor()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER user_module_access_actor_stamp
BEFORE INSERT OR UPDATE OR DELETE ON public.user_module_access
FOR EACH ROW EXECUTE FUNCTION public.enforce_user_module_access_actor();

CREATE OR REPLACE FUNCTION public.revoke_module_access_on_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $trigger$
DECLARE
    old_role TEXT;
    new_role TEXT;
BEGIN
    IF NEW.role_id IS NOT DISTINCT FROM OLD.role_id THEN
        RETURN NEW;
    END IF;

    SELECT name INTO old_role FROM public.role WHERE id = OLD.role_id;
    SELECT name INTO new_role FROM public.role WHERE id = NEW.role_id;

    IF old_role = 'User' AND new_role IN ('Admin', 'Superadmin') THEN
        UPDATE public.user_module_access
        SET status = 'Inactive'
        WHERE user_id = OLD.id AND status = 'Active';
    END IF;

    RETURN NEW;
END;
$trigger$;

ALTER FUNCTION public.revoke_module_access_on_role_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.revoke_module_access_on_role_change()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER a_revoke_module_access_on_role_change
BEFORE UPDATE OF role_id ON public.app_user
FOR EACH ROW EXECUTE FUNCTION public.revoke_module_access_on_role_change();

DO $functions$
DECLARE
    app_user_id_type TEXT;
    module_function_signature TEXT;
    access_function_signature TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    EXECUTE pg_catalog.replace($function$
        CREATE OR REPLACE FUNCTION public.manage_user_module_access(
            p_actor_id __ID_TYPE__,
            p_target_user_id __ID_TYPE__,
            p_module_ids BIGINT[]
        )
        RETURNS INTEGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            requested_count INTEGER;
            changed_count INTEGER := 0;
            affected_count INTEGER;
            actor_role TEXT;
            target_role TEXT;
        BEGIN
            IF p_actor_id IS NULL OR p_target_user_id IS NULL
                OR p_module_ids IS NULL OR cardinality(p_module_ids) > 100
                OR EXISTS (
                    SELECT requested.module_id
                    FROM unnest(p_module_ids) AS requested(module_id)
                    GROUP BY requested.module_id
                    HAVING COUNT(*) > 1
                ) THEN
                RAISE EXCEPTION 'Invalid module access change request'
                    USING ERRCODE = '22023';
            END IF;

            PERFORM 1
            FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id
            FOR UPDATE;

            PERFORM pg_catalog.set_config('app.user_id', p_actor_id::TEXT, TRUE);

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
                RAISE EXCEPTION 'Only an eligible Admin or Superadmin may change module access'
                    USING ERRCODE = '42501';
            END IF;

            SELECT account_role.name
            INTO target_role
            FROM public.app_user AS target
            JOIN public.role AS account_role
              ON account_role.id = target.role_id
             AND account_role.name = 'User'
             AND account_role.status = 'Active'
            WHERE target.id = p_target_user_id
              AND target.status = 'Active'
              AND target.approval_status = 'Approved'
              AND target.is_blocked = FALSE;

            IF target_role IS NULL THEN
                RAISE EXCEPTION 'Module access requires an eligible User target'
                    USING ERRCODE = '42501';
            END IF;

            SELECT COUNT(*)::INTEGER
            INTO requested_count
            FROM unnest(p_module_ids) AS requested(module_id)
            JOIN public.module AS module
              ON module.id = requested.module_id
             AND module.status = 'Active';

            IF requested_count <> cardinality(p_module_ids) THEN
                RAISE EXCEPTION 'Modules must belong to the active catalogue'
                    USING ERRCODE = '22023';
            END IF;

            UPDATE public.user_module_access
            SET status = 'Inactive'
            WHERE user_id = p_target_user_id
              AND status = 'Active'
              AND NOT (module_id = ANY(p_module_ids));
            GET DIAGNOSTICS affected_count = ROW_COUNT;
            changed_count := changed_count + affected_count;

            UPDATE public.user_module_access
            SET status = 'Active'
            WHERE user_id = p_target_user_id
              AND status = 'Inactive'
              AND module_id = ANY(p_module_ids);
            GET DIAGNOSTICS affected_count = ROW_COUNT;
            changed_count := changed_count + affected_count;

            INSERT INTO public.user_module_access (user_id, module_id, granted_by)
            SELECT p_target_user_id, requested.module_id, p_actor_id
            FROM unnest(p_module_ids) AS requested(module_id)
            WHERE NOT EXISTS (
                SELECT 1
                FROM public.user_module_access AS existing
                WHERE existing.user_id = p_target_user_id
                  AND existing.module_id = requested.module_id
            );
            GET DIAGNOSTICS affected_count = ROW_COUNT;
            changed_count := changed_count + affected_count;

            RETURN changed_count;
        END;
        $body$;
    $function$, '__ID_TYPE__', app_user_id_type);

    module_function_signature := pg_catalog.format(
        'public.manage_user_module_access(%s,%s,bigint[])',
        app_user_id_type, app_user_id_type
    );
    EXECUTE pg_catalog.format(
        'ALTER FUNCTION %s OWNER TO postgres', module_function_signature
    );
    EXECUTE pg_catalog.format(
        'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',
        module_function_signature
    );
    EXECUTE pg_catalog.format(
        'GRANT EXECUTE ON FUNCTION %s TO service_role',
        module_function_signature
    );

    EXECUTE pg_catalog.replace($function$
        CREATE OR REPLACE FUNCTION public.manage_user_access_managed_roles(
            p_actor_id __ID_TYPE__,
            p_target_user_id __ID_TYPE__,
            p_right_ids BIGINT[],
            p_module_ids BIGINT[]
        )
        RETURNS INTEGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            target_role TEXT;
            changed_count INTEGER;
        BEGIN
            IF p_module_ids IS NULL THEN
                RAISE EXCEPTION 'Invalid module access change request'
                    USING ERRCODE = '22023';
            END IF;

            SELECT account_role.name
            INTO target_role
            FROM public.app_user AS target
            JOIN public.role AS account_role
              ON account_role.id = target.role_id
             AND account_role.status = 'Active'
            WHERE target.id = p_target_user_id
              AND target.status = 'Active'
              AND target.approval_status = 'Approved'
              AND target.is_blocked = FALSE;

            IF target_role NOT IN ('User', 'Admin') THEN
                RAISE EXCEPTION 'Module and action permissions require an eligible User or Admin target'
                    USING ERRCODE = '42501';
            END IF;

            IF target_role = 'Admin' THEN
                IF cardinality(p_module_ids) <> 0 THEN
                    RAISE EXCEPTION 'Admin module access is implicit and cannot be explicitly assigned'
                        USING ERRCODE = '22023';
                END IF;
                RETURN public.manage_user_permissions_managed_roles(
                    p_actor_id, p_target_user_id, p_right_ids
                );
            END IF;

            changed_count := public.manage_user_permissions_managed_roles(
                p_actor_id, p_target_user_id, p_right_ids
            );
            RETURN changed_count + public.manage_user_module_access(
                p_actor_id, p_target_user_id, p_module_ids
            );
        END;
        $body$;
    $function$, '__ID_TYPE__', app_user_id_type);

    access_function_signature := pg_catalog.format(
        'public.manage_user_access_managed_roles(%s,%s,bigint[],bigint[])',
        app_user_id_type, app_user_id_type
    );
    EXECUTE pg_catalog.format(
        'ALTER FUNCTION %s OWNER TO postgres', access_function_signature
    );
    EXECUTE pg_catalog.format(
        'REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role',
        access_function_signature
    );
    EXECUTE pg_catalog.format(
        'GRANT EXECUTE ON FUNCTION %s TO service_role',
        access_function_signature
    );
    EXECUTE pg_catalog.format(
        'COMMENT ON FUNCTION %s IS %L',
        access_function_signature,
        'Atomically reconciles explicit module visibility and action rights for eligible managed accounts. Admin module visibility is implicit; only service_role may execute.'
    );
END;
$functions$;
