DO $preflight$
DECLARE
    required_table TEXT;
    required_column TEXT;
BEGIN
    IF to_regclass('public.product') IS NULL
        OR to_regclass('public.app_user') IS NULL
        OR to_regclass('public.role') IS NULL THEN
        RAISE EXCEPTION
            'Product soft-delete RPC requires public.product, public.app_user, and public.role';
    END IF;

    FOREACH required_table IN ARRAY ARRAY['product', 'app_user', 'role']
    LOOP
        FOREACH required_column IN ARRAY CASE required_table
            WHEN 'product' THEN ARRAY['prodcode', 'is_deleted']
            WHEN 'app_user' THEN ARRAY[
                'auth_user_id', 'email', 'role_id', 'status',
                'approval_status', 'is_blocked'
            ]
            ELSE ARRAY['id', 'name', 'status']
        END
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM pg_catalog.pg_attribute AS attribute
                WHERE attribute.attrelid =
                    pg_catalog.to_regclass('public.' || required_table)
                  AND attribute.attname = required_column
                  AND attribute.attnum > 0
                  AND NOT attribute.attisdropped
            ) THEN
                RAISE EXCEPTION
                    'Product soft-delete RPC requires column public.%.%',
                    required_table, required_column;
            END IF;
        END LOOP;
    END LOOP;
END;
$preflight$;

CREATE FUNCTION public.set_product_deleted(
    p_prodcode TEXT,
    p_is_deleted BOOLEAN,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    affected_count INTEGER;
BEGIN
    IF p_prodcode IS NULL
        OR pg_catalog.btrim(p_prodcode) = ''
        OR pg_catalog.char_length(p_prodcode) > 6
        OR p_is_deleted IS NULL
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid product transition request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email
    INTO actor_email
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this product transition'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    UPDATE public.product AS item
    SET is_deleted = p_is_deleted
    WHERE item.prodcode = p_prodcode
      AND item.is_deleted IS DISTINCT FROM p_is_deleted;
    GET DIAGNOSTICS affected_count = ROW_COUNT;

    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.set_product_deleted(TEXT, BOOLEAN, UUID)
    OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.set_product_deleted(TEXT, BOOLEAN, UUID)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_product_deleted(TEXT, BOOLEAN, UUID)
    TO service_role;

COMMENT ON FUNCTION public.set_product_deleted(TEXT, BOOLEAN, UUID) IS
    'Atomically transitions an existing Product soft-delete flag with transaction-local audit identity derived from an eligible app_user. Callable only by service_role; Product triggers and child-record restrictions remain active.';
