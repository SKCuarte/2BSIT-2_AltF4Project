DO $migration$
DECLARE
    id_type TEXT;
    role_change_signature TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id' AND attribute.attnum > 0
      AND NOT attribute.attisdropped;
    IF id_type NOT IN ('uuid', 'bigint') THEN
        RAISE EXCEPTION 'Migration 022 supports UUID or BIGINT app_user IDs only';
    END IF;
    role_change_signature := format('public.change_managed_user_role(%s,%s,text,text)', id_type, id_type);
    IF to_regprocedure(role_change_signature) IS NULL
        OR NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_trigger AS trigger
            WHERE trigger.tgrelid = 'public.app_user'::regclass
              AND trigger.tgname = 'revoke_rights_on_managed_role_change'
              AND trigger.tgfoid = to_regprocedure('public.revoke_rights_on_managed_role_change()')
              AND trigger.tgenabled IN ('O', 'A') AND NOT trigger.tgisinternal
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_trigger AS trigger
            WHERE trigger.tgrelid = 'public.app_user'::regclass
              AND trigger.tgname = 'trg_app_user_protect_last_superadmin'
              AND trigger.tgfoid = to_regprocedure('public.protect_last_active_superadmin()')
              AND trigger.tgenabled IN ('O', 'A') AND NOT trigger.tgisinternal
        ) THEN
        RAISE EXCEPTION 'Migration 022 requires the enabled migration 008 and 020 role guards and RPC';
    END IF;

    EXECUTE replace($function$
        CREATE OR REPLACE FUNCTION public.change_managed_user_role(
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
                OR p_expected_role NOT IN ('User', 'Admin', 'Superadmin')
                OR p_new_role NOT IN ('User', 'Admin', 'Superadmin')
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

    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', role_change_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', role_change_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', role_change_signature);
END;
$migration$;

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
    SELECT name INTO new_role FROM public.role WHERE id = NEW.role_id AND status = 'Active';
    IF current_setting('transaction_isolation') <> 'read committed'
        OR old_role IS NULL OR new_role IS NULL
        OR old_role NOT IN ('User', 'Admin', 'Superadmin')
        OR new_role NOT IN ('User', 'Admin', 'Superadmin')
        OR OLD.status IS DISTINCT FROM 'Active'
        OR OLD.approval_status IS DISTINCT FROM 'Approved'
        OR OLD.is_blocked IS DISTINCT FROM FALSE
        OR NEW.status IS DISTINCT FROM 'Active'
        OR NEW.approval_status IS DISTINCT FROM 'Approved'
        OR NEW.is_blocked IS DISTINCT FROM FALSE
        OR NOT EXISTS (
            SELECT 1 FROM public.app_user AS actor
            JOIN public.role AS role ON role.id = actor.role_id
            WHERE actor.id::TEXT = NULLIF(current_setting('app.user_id', TRUE), '')
              AND role.name = 'Superadmin' AND role.status = 'Active'
              AND actor.status = 'Active' AND actor.approval_status = 'Approved'
              AND actor.is_blocked = FALSE
        ) THEN
        RAISE EXCEPTION 'Only an eligible Superadmin may change an eligible account role under READ COMMITTED'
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
