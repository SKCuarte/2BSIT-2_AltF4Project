DO $$
BEGIN
    IF to_regrole('anon') IS NULL
        OR to_regrole('authenticated') IS NULL
        OR to_regrole('service_role') IS NULL
        OR to_regrole('supabase_auth_admin') IS NULL THEN
        RAISE EXCEPTION 'Supabase anon, authenticated, service_role, and supabase_auth_admin roles are required';
    END IF;
END;
$$;

CREATE OR REPLACE VIEW public.active_customers
WITH (security_barrier = true) AS
SELECT
    customer.customer_id,
    customer.customer_name,
    customer.customer_address,
    customer.terms,
    CASE
        WHEN auth.role() = 'service_role'
          OR EXISTS (
              SELECT 1
              FROM public.app_user AS account
              JOIN public.role AS account_role
                ON account_role.id = account.role_id
              WHERE account.auth_user_id = auth.uid()
                AND account.status = 'Active'
                AND account.approval_status = 'Approved'
                AND account.is_blocked = FALSE
                AND account_role.status = 'Active'
                AND account_role.name IN ('Admin', 'Superadmin')
          )
        THEN customer.status
        ELSE NULL
    END::VARCHAR(8) AS status,
    CASE
        WHEN auth.role() = 'service_role'
          OR EXISTS (
              SELECT 1
              FROM public.app_user AS account
              JOIN public.role AS account_role
                ON account_role.id = account.role_id
              WHERE account.auth_user_id = auth.uid()
                AND account.status = 'Active'
                AND account.approval_status = 'Approved'
                AND account.is_blocked = FALSE
                AND account_role.status = 'Active'
                AND account_role.name IN ('Admin', 'Superadmin')
          )
        THEN customer.stamp
        ELSE NULL
    END::VARCHAR(80) AS stamp
FROM public."CUSTOMER" AS customer
WHERE customer.status = 'Active'
  AND (
      auth.role() = 'service_role'
      OR EXISTS (
          SELECT 1
          FROM public.app_user AS account
          JOIN public.role AS account_role
            ON account_role.id = account.role_id
          WHERE account.auth_user_id = auth.uid()
            AND account.status = 'Active'
            AND account.approval_status = 'Approved'
            AND account.is_blocked = FALSE
            AND account_role.status = 'Active'
            AND (
                account_role.name = 'Superadmin'
                OR (
                    account_role.name IN ('Admin', 'User')
                    AND EXISTS (
                        SELECT 1
                        FROM public.v_user_effective_rights AS effective_right
                        WHERE effective_right.user_id = account.id
                          AND effective_right.module_code = 'CUSTOMER'
                          AND effective_right.granted
                    )
                )
            )
      )
  );

COMMENT ON VIEW public.active_customers IS
    'Active Customer rows for eligible accounts with Customer access; status and stamp are visible only to Admin, Superadmin, and service_role.';

CREATE OR REPLACE VIEW public.active_products
WITH (security_barrier = true) AS
SELECT
    product.product_id,
    product.product_name,
    product.unit,
    CASE
        WHEN auth.role() = 'service_role'
          OR EXISTS (
              SELECT 1
              FROM public.app_user AS account
              JOIN public.role AS account_role
                ON account_role.id = account.role_id
              WHERE account.auth_user_id = auth.uid()
                AND account.status = 'Active'
                AND account.approval_status = 'Approved'
                AND account.is_blocked = FALSE
                AND account_role.status = 'Active'
                AND account_role.name IN ('Admin', 'Superadmin')
          )
        THEN product.status
        ELSE NULL
    END::VARCHAR(8) AS status,
    CASE
        WHEN auth.role() = 'service_role'
          OR EXISTS (
              SELECT 1
              FROM public.app_user AS account
              JOIN public.role AS account_role
                ON account_role.id = account.role_id
              WHERE account.auth_user_id = auth.uid()
                AND account.status = 'Active'
                AND account.approval_status = 'Approved'
                AND account.is_blocked = FALSE
                AND account_role.status = 'Active'
                AND account_role.name IN ('Admin', 'Superadmin')
          )
        THEN product.stamp
        ELSE NULL
    END::VARCHAR(80) AS stamp
FROM public."PRODUCT" AS product
WHERE product.status = 'Active'
  AND (
      auth.role() = 'service_role'
      OR EXISTS (
          SELECT 1
          FROM public.app_user AS account
          JOIN public.role AS account_role
            ON account_role.id = account.role_id
          WHERE account.auth_user_id = auth.uid()
            AND account.status = 'Active'
            AND account.approval_status = 'Approved'
            AND account.is_blocked = FALSE
            AND account_role.status = 'Active'
            AND (
                account_role.name = 'Superadmin'
                OR (
                    account_role.name IN ('Admin', 'User')
                    AND EXISTS (
                        SELECT 1
                        FROM public.v_user_effective_rights AS effective_right
                        WHERE effective_right.user_id = account.id
                          AND effective_right.module_code = 'PRODUCT'
                          AND effective_right.granted
                    )
                )
            )
      )
  );

COMMENT ON VIEW public.active_products IS
    'Active Product rows for eligible accounts with Product access; status and stamp are visible only to Admin, Superadmin, and service_role.';

REVOKE ALL ON TABLE public.active_customers, public.active_products
    FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.active_customers, public.active_products
    TO authenticated, service_role;

CREATE POLICY app_user_auth_access_token_hook_select
ON public.app_user
FOR SELECT
TO supabase_auth_admin
USING (
    auth_user_id =
      NULLIF(current_setting('app.auth_access_token_user_id', TRUE), '')::UUID
);

GRANT USAGE ON SCHEMA public TO supabase_auth_admin;
GRANT SELECT ON TABLE public.app_user, public.role TO supabase_auth_admin;

CREATE OR REPLACE FUNCTION public.custom_access_token_hook(event JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
    target_user_id UUID;
    eligible BOOLEAN := FALSE;
    claims JSONB;
BEGIN
    IF pg_catalog.jsonb_typeof(event) IS DISTINCT FROM 'object'
        OR pg_catalog.jsonb_typeof(event -> 'claims') IS DISTINCT FROM 'object'
        OR event ->> 'user_id' IS NULL THEN
        RETURN pg_catalog.jsonb_build_object(
            'error',
            pg_catalog.jsonb_build_object(
                'http_code', 403,
                'message', 'Account access is unavailable.'
            )
        );
    END IF;

    target_user_id := (event ->> 'user_id')::UUID;
    claims := event -> 'claims';

    PERFORM pg_catalog.set_config(
        'app.auth_access_token_user_id',
        target_user_id::TEXT,
        TRUE
    );

    SELECT account.status = 'Active'
        AND account.approval_status = 'Approved'
        AND account.is_blocked = FALSE
        AND account_role.status = 'Active'
    INTO eligible
    FROM public.app_user AS account
    JOIN public.role AS account_role
      ON account_role.id = account.role_id
    WHERE account.auth_user_id = target_user_id;

    claims := pg_catalog.jsonb_set(
        claims,
        '{role}',
        CASE
            WHEN eligible IS TRUE
              AND claims #> '{app_metadata,must_change_password}' IS DISTINCT FROM 'true'::JSONB
            THEN '"authenticated"'::JSONB
            ELSE '"anon"'::JSONB
        END,
        TRUE
    );

    RETURN pg_catalog.jsonb_build_object('claims', claims);
END;
$$;

REVOKE ALL ON FUNCTION public.custom_access_token_hook(JSONB)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.custom_access_token_hook(JSONB)
    TO supabase_auth_admin;

COMMENT ON FUNCTION public.custom_access_token_hook(JSONB) IS
    'Keeps Auth sessions for missing, ineligible, or first-setup accounts in the anon database role until an eligible account completes setup.';
