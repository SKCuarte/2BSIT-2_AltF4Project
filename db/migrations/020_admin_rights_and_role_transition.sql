CREATE OR REPLACE FUNCTION public.enforce_user_permission_user_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
DECLARE
    target_role TEXT;
BEGIN
    SELECT role.name INTO target_role
    FROM public.app_user AS account
    JOIN public.role AS role ON role.id = account.role_id AND role.status = 'Active'
    WHERE account.id = NEW.user_id
    FOR SHARE OF account;

    IF target_role = 'User' THEN
        RETURN NEW;
    END IF;
    IF target_role = 'Admin' AND EXISTS (
        SELECT 1
        FROM public.app_user AS actor
        JOIN public.role AS role ON role.id = actor.role_id
        WHERE actor.id::TEXT = NULLIF(current_setting('app.user_id', TRUE), '')
          AND role.name = 'Superadmin' AND role.status = 'Active'
          AND actor.status = 'Active' AND actor.approval_status = 'Approved'
          AND actor.is_blocked = FALSE
    ) THEN
        RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Rights assignments require an authorized actor and target'
        USING ERRCODE = '42501';
END;
$guard$;

CREATE OR REPLACE FUNCTION public.revoke_rights_on_managed_role_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
DECLARE
    old_role TEXT;
    new_role TEXT;
BEGIN
    IF NEW.role_id IS NOT DISTINCT FROM OLD.role_id THEN
        RETURN NEW;
    END IF;
    SELECT name INTO old_role FROM public.role WHERE id = OLD.role_id;
    SELECT name INTO new_role FROM public.role WHERE id = NEW.role_id;
    IF NOT ((old_role = 'User' AND new_role = 'Admin')
         OR (old_role = 'Admin' AND new_role = 'User')) THEN
        RETURN NEW;
    END IF;
    IF OLD.status IS DISTINCT FROM 'Active'
        OR OLD.approval_status IS DISTINCT FROM 'Approved'
        OR OLD.is_blocked IS DISTINCT FROM FALSE
        OR NEW.status IS DISTINCT FROM 'Active'
        OR NEW.approval_status IS DISTINCT FROM 'Approved'
        OR NEW.is_blocked IS DISTINCT FROM FALSE
        OR NOT EXISTS (
            SELECT 1 FROM public.role WHERE id = NEW.role_id AND status = 'Active'
        )
        OR NOT EXISTS (
            SELECT 1 FROM public.app_user AS actor
            JOIN public.role AS role ON role.id = actor.role_id
            WHERE actor.id::TEXT = NULLIF(current_setting('app.user_id', TRUE), '')
              AND role.name = 'Superadmin' AND role.status = 'Active'
              AND actor.status = 'Active' AND actor.approval_status = 'Approved'
              AND actor.is_blocked = FALSE
        ) THEN
        RAISE EXCEPTION 'Only an eligible Superadmin may change an eligible account role'
            USING ERRCODE = '42501';
    END IF;

    UPDATE public.user_permission
    SET status = 'Inactive'
    WHERE user_id = OLD.id AND status = 'Active';
    RETURN NEW;
END;
$guard$;

ALTER FUNCTION public.revoke_rights_on_managed_role_change() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.revoke_rights_on_managed_role_change()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER revoke_rights_on_managed_role_change
BEFORE UPDATE OF role_id ON public.app_user
FOR EACH ROW EXECUTE FUNCTION public.revoke_rights_on_managed_role_change();

DO $migration$
DECLARE
    id_type TEXT;
    original_signature TEXT;
    old_wrapper_signature TEXT;
    new_wrapper_signature TEXT;
    role_change_signature TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id' AND attribute.attnum > 0
      AND NOT attribute.attisdropped;
    IF id_type NOT IN ('uuid', 'bigint') THEN
        RAISE EXCEPTION 'Migration 020 supports UUID or BIGINT app_user IDs only';
    END IF;
    original_signature := format('public.manage_user_permissions(%s,%s,bigint[])', id_type, id_type);
    old_wrapper_signature := format('public.manage_user_permissions_user_only(%s,%s,bigint[])', id_type, id_type);
    new_wrapper_signature := format('public.manage_user_permissions_managed_roles(%s,%s,bigint[])', id_type, id_type);
    role_change_signature := format('public.change_managed_user_role(%s,%s,text,text)', id_type, id_type);
    IF to_regprocedure(original_signature) IS NULL OR to_regprocedure(old_wrapper_signature) IS NULL THEN
        RAISE EXCEPTION 'Migration 020 requires migrations 016 and 019';
    END IF;

    EXECUTE replace($function$
        CREATE FUNCTION public.manage_user_permissions_managed_roles(
            p_actor_id __ID_TYPE__, p_target_user_id __ID_TYPE__, p_right_ids BIGINT[]
        )
        RETURNS INTEGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            target_role TEXT;
        BEGIN
            PERFORM 1 FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id FOR UPDATE;
            SELECT role.name INTO target_role
            FROM public.app_user AS account
            JOIN public.role AS role ON role.id = account.role_id AND role.status = 'Active'
            WHERE account.id = p_target_user_id;
            IF target_role IS NULL OR target_role NOT IN ('User', 'Admin') THEN
                RAISE EXCEPTION 'Rights assignments require a User or Admin target'
                    USING ERRCODE = '42501';
            END IF;
            RETURN public.manage_user_permissions(p_actor_id, p_target_user_id, p_right_ids);
        END;
        $body$;
    $function$, '__ID_TYPE__', id_type);

    EXECUTE replace($function$
        CREATE FUNCTION public.change_managed_user_role(
            p_actor_id __ID_TYPE__, p_target_user_id __ID_TYPE__,
            p_expected_role TEXT, p_new_role TEXT
        )
        RETURNS BOOLEAN
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            actual_role TEXT;
            next_role_id public.role.id%TYPE;
        BEGIN
            IF p_actor_id IS NULL OR p_target_user_id IS NULL
                OR p_expected_role IS NULL OR p_new_role IS NULL
                OR p_expected_role NOT IN ('User', 'Admin')
                OR p_new_role NOT IN ('User', 'Admin')
                OR p_expected_role = p_new_role THEN
                RAISE EXCEPTION 'Invalid managed role transition' USING ERRCODE = '22023';
            END IF;
            PERFORM 1 FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id FOR UPDATE;
            IF NOT EXISTS (
                SELECT 1 FROM public.app_user AS actor
                JOIN public.role AS role ON role.id = actor.role_id
                WHERE actor.id = p_actor_id
                  AND role.name = 'Superadmin' AND role.status = 'Active'
                  AND actor.status = 'Active' AND actor.approval_status = 'Approved'
                  AND actor.is_blocked = FALSE
            ) THEN
                RAISE EXCEPTION 'Only an eligible Superadmin may change roles'
                    USING ERRCODE = '42501';
            END IF;
            SELECT role.name INTO actual_role
            FROM public.app_user AS account
            JOIN public.role AS role ON role.id = account.role_id AND role.status = 'Active'
            WHERE account.id = p_target_user_id
              AND account.status = 'Active' AND account.approval_status = 'Approved'
              AND account.is_blocked = FALSE;
            IF actual_role IS DISTINCT FROM p_expected_role THEN
                RETURN FALSE;
            END IF;
            SELECT id INTO next_role_id FROM public.role
            WHERE name = p_new_role AND status = 'Active';
            IF next_role_id IS NULL THEN
                RAISE EXCEPTION 'Active target role not found' USING ERRCODE = '22023';
            END IF;
            PERFORM set_config('app.user_id', p_actor_id::TEXT, TRUE);
            UPDATE public.app_user SET role_id = next_role_id WHERE id = p_target_user_id;
            RETURN TRUE;
        END;
        $body$;
    $function$, '__ID_TYPE__', id_type);

    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', new_wrapper_signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', role_change_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', new_wrapper_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', role_change_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', old_wrapper_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', new_wrapper_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', role_change_signature);
END;
$migration$;
