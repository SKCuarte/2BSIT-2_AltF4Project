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
    IF id_type IS NULL OR id_type NOT IN ('uuid', 'bigint') THEN
        RAISE EXCEPTION 'Migration 023 supports UUID or BIGINT app_user IDs only';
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
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_trigger AS trigger
            WHERE trigger.tgrelid = 'public.user_permission'::regclass
              AND trigger.tgname = 'enforce_user_permission_user_target'
              AND trigger.tgfoid = to_regprocedure('public.enforce_user_permission_user_target()')
              AND trigger.tgenabled IN ('O', 'A') AND NOT trigger.tgisinternal
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_trigger AS trigger
            WHERE trigger.tgrelid = 'public.app_user'::regclass
              AND trigger.tgname = 'trg_app_user_protect_truncate'
              AND trigger.tgfoid = to_regprocedure('public.protect_app_user_truncate()')
              AND trigger.tgenabled IN ('O', 'A') AND NOT trigger.tgisinternal
        )
        OR NOT EXISTS (
            SELECT 1 FROM pg_catalog.pg_trigger AS trigger
            WHERE trigger.tgrelid = 'public.role'::regclass
              AND trigger.tgname = 'trg_role_protect_last_superadmin'
              AND trigger.tgfoid = to_regprocedure('public.protect_last_active_superadmin()')
              AND trigger.tgenabled IN ('O', 'A') AND NOT trigger.tgisinternal
        ) THEN
        RAISE EXCEPTION 'Migration 023 requires the enabled migration 008, 020 and 022 guards and RPC';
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
            actor_role TEXT;
            actual_role TEXT;
            next_role_id public.role.id%TYPE;
        BEGIN
            IF p_actor_id IS NULL OR p_target_user_id IS NULL
                OR p_expected_role IS NULL OR p_new_role IS NULL
                OR p_expected_role NOT IN ('User', 'Admin', 'Superadmin')
                OR p_new_role NOT IN ('User', 'Admin', 'Superadmin')
                OR current_setting('transaction_isolation') <> 'read committed' THEN
                RAISE EXCEPTION 'Invalid managed role request or isolation level' USING ERRCODE = '22023';
            END IF;
            PERFORM 1 FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id FOR UPDATE;
            PERFORM 1 FROM public.role AS role
            WHERE role.name IN ('User', 'Admin', 'Superadmin')
            ORDER BY role.id FOR SHARE;
            SELECT role.name INTO actor_role
            FROM public.app_user AS actor
            JOIN public.role AS role ON role.id = actor.role_id
            WHERE actor.id = p_actor_id
              AND role.name IN ('Admin', 'Superadmin') AND role.status = 'Active'
              AND actor.status = 'Active' AND actor.approval_status = 'Approved'
              AND actor.is_blocked = FALSE;
            IF actor_role IS NULL
                OR (actor_role = 'Admin' AND
                    (p_expected_role <> 'User' OR p_new_role <> 'User')) THEN
                RAISE EXCEPTION 'The actor cannot perform this role request'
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
            IF p_expected_role = p_new_role THEN
                RETURN TRUE;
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
    IF target_role IN ('Admin', 'Superadmin') AND EXISTS (
        SELECT 1
        FROM public.app_user AS actor
        JOIN public.role AS role ON role.id = actor.role_id
        WHERE actor.id::TEXT = NULLIF(current_setting('app.user_id', TRUE), '')
          AND role.name = 'Superadmin' AND role.status = 'Active'
          AND actor.status = 'Active' AND actor.approval_status = 'Approved'
          AND actor.is_blocked = FALSE
    ) THEN
        IF target_role = 'Admin' THEN
            RETURN NEW;
        END IF;
        IF TG_OP = 'UPDATE' THEN
            IF OLD.status = 'Active' AND NEW.status = 'Inactive'
                AND (to_jsonb(NEW) - 'status' - 'stamp')
                    IS NOT DISTINCT FROM (to_jsonb(OLD) - 'status' - 'stamp') THEN
                RETURN NEW;
            END IF;
        END IF;
    END IF;
    RAISE EXCEPTION 'Rights assignments require an authorized actor and target'
        USING ERRCODE = '42501';
END;
$guard$;

ALTER FUNCTION public.enforce_user_permission_user_target() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_user_permission_user_target()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.protect_last_active_superadmin()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
BEGIN
    IF TG_TABLE_NAME = 'app_user' THEN
        IF NOT public.app_user_is_active_superadmin(OLD) THEN
            RETURN NULL;
        END IF;
        IF TG_OP = 'UPDATE' AND public.app_user_is_active_superadmin(NEW) THEN
            RETURN NULL;
        END IF;
    END IF;

    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Superadmin eligibility changes require READ COMMITTED isolation'
            USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended('public.protect_last_active_superadmin', 0));
    IF NOT EXISTS (
        SELECT 1 FROM public.app_user account
        WHERE public.app_user_is_active_superadmin(account)
    ) THEN
        RAISE EXCEPTION 'At least one active, unblocked, approved Superadmin must remain'
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NULL;
END;
$guard$;

CREATE OR REPLACE FUNCTION public.protect_app_user_truncate()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
BEGIN
    IF current_setting('transaction_isolation') <> 'read committed' THEN
        RAISE EXCEPTION 'Truncating app_user requires READ COMMITTED isolation'
            USING ERRCODE = '42501';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.app_user account
        WHERE public.app_user_is_active_superadmin(account)
    ) THEN
        RAISE EXCEPTION 'Cannot truncate app_user while an active Superadmin exists'
            USING ERRCODE = 'restrict_violation';
    END IF;
    RETURN NULL;
END;
$guard$;

ALTER FUNCTION public.protect_last_active_superadmin() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.protect_last_active_superadmin()
    FROM PUBLIC, anon, authenticated, service_role;

ALTER FUNCTION public.protect_app_user_truncate() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.protect_app_user_truncate()
    FROM PUBLIC, anon, authenticated, service_role;
