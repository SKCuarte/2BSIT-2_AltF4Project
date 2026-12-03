-- Migration 016 remains unchanged. This guard wraps its transactional RPC and
-- retains its actor, eligibility, catalogue, locking, and stamp checks.
CREATE OR REPLACE FUNCTION public.enforce_user_permission_user_target()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $guard$
DECLARE
    target_role TEXT;
BEGIN
    SELECT role.name
    INTO target_role
    FROM public.app_user AS account
    JOIN public.role AS role ON role.id = account.role_id AND role.status = 'Active'
    WHERE account.id = NEW.user_id
    FOR SHARE OF account;

    IF target_role IS DISTINCT FROM 'User' THEN
        RAISE EXCEPTION 'Rights assignments require a User target'
            USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$guard$;

ALTER FUNCTION public.enforce_user_permission_user_target() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.enforce_user_permission_user_target()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER enforce_user_permission_user_target
BEFORE INSERT OR UPDATE ON public.user_permission
FOR EACH ROW EXECUTE FUNCTION public.enforce_user_permission_user_target();

DO $migration$
DECLARE
    id_type TEXT;
    original_signature TEXT;
    wrapper_signature TEXT;
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    IF id_type NOT IN ('uuid', 'bigint') THEN
        RAISE EXCEPTION 'Migration 019 supports UUID or BIGINT app_user IDs only';
    END IF;
    original_signature := format('public.manage_user_permissions(%s,%s,bigint[])', id_type, id_type);
    wrapper_signature := format('public.manage_user_permissions_user_only(%s,%s,bigint[])', id_type, id_type);
    IF to_regprocedure(original_signature) IS NULL THEN
        RAISE EXCEPTION 'Migration 019 requires the migration 016 permission RPC';
    END IF;

    EXECUTE replace($function$
        CREATE FUNCTION public.manage_user_permissions_user_only(
            p_actor_id __ID_TYPE__,
            p_target_user_id __ID_TYPE__,
            p_right_ids BIGINT[]
        )
        RETURNS INTEGER
        LANGUAGE plpgsql
        SECURITY DEFINER
        SET search_path = pg_catalog, public
        AS $body$
        DECLARE
            target_role TEXT;
        BEGIN
            PERFORM 1
            FROM public.app_user AS account
            WHERE account.id IN (p_actor_id, p_target_user_id)
            ORDER BY account.id
            FOR UPDATE;

            SELECT role.name
            INTO target_role
            FROM public.app_user AS account
            JOIN public.role AS role ON role.id = account.role_id AND role.status = 'Active'
            WHERE account.id = p_target_user_id;

            IF target_role IS DISTINCT FROM 'User' THEN
                RAISE EXCEPTION 'Rights assignments require a User target'
                    USING ERRCODE = '42501';
            END IF;
            RETURN public.manage_user_permissions(p_actor_id, p_target_user_id, p_right_ids);
        END;
        $body$;
    $function$, '__ID_TYPE__', id_type);

    EXECUTE format('ALTER FUNCTION %s OWNER TO postgres', wrapper_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', wrapper_signature);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', wrapper_signature);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated, service_role', original_signature);
END;
$migration$;
