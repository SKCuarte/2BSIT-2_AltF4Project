-- Run after all migrations. Temporary application-role fixtures are rolled back.
BEGIN;

INSERT INTO public.app_user (
    first_name, last_name, email, role_id, auth_user_id, approval_status, status, is_blocked,
    email_verified_at
)
SELECT fixture.first_name,
       fixture.last_name,
       fixture.email,
       account_role.id,
       fixture.auth_user_id::UUID,
       fixture.approval_status,
       fixture.account_status,
       fixture.is_blocked,
       auth_user.email_confirmed_at
FROM (VALUES
    ('View', 'GrantedAdmin', 'view.grantedadmin@example.invalid', 'Admin', '00000000-0000-4000-8000-000000000011', 'Approved', 'Active', FALSE),
    ('View', 'ImplicitAdmin', 'view.implicitadmin@example.invalid', 'Admin', '00000000-0000-4000-8000-000000000012', 'Approved', 'Active', FALSE),
    ('View', 'Superadmin', 'view.superadmin@example.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000013', 'Approved', 'Active', FALSE),
    ('View', 'GrantedUser', 'view.granteduser@example.invalid', 'User', '00000000-0000-4000-8000-000000000014', 'Approved', 'Active', FALSE),
    ('View', 'UnGrantedUser', 'view.ungranteduser@example.invalid', 'User', '00000000-0000-4000-8000-000000000015', 'Approved', 'Active', FALSE),
    ('View', 'InactiveGrantUser', 'view.inactivegrant@example.invalid', 'User', '00000000-0000-4000-8000-000000000016', 'Approved', 'Active', FALSE),
    ('View', 'InactiveUser', 'view.inactiveuser@example.invalid', 'User', '00000000-0000-4000-8000-000000000017', 'Approved', 'Active', FALSE),
    ('View', 'BlockedUser', 'view.blockeduser@example.invalid', 'User', '00000000-0000-4000-8000-000000000018', 'Approved', 'Active', FALSE),
    ('View', 'PendingUser', 'view.pendinguser@example.invalid', 'User', '00000000-0000-4000-8000-000000000019', 'Approved', 'Active', FALSE),
    ('View', 'RejectedUser', 'view.rejecteduser@example.invalid', 'User', '00000000-0000-4000-8000-000000000020', 'Approved', 'Active', FALSE)
) AS fixture(first_name, last_name, email, role_name, auth_user_id, approval_status, account_status, is_blocked)
JOIN public.role AS account_role ON account_role.name = fixture.role_name
JOIN auth.users AS auth_user
  ON auth_user.id = fixture.auth_user_id::UUID
 AND lower(auth_user.email) = lower(fixture.email);

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT FROM public.app_user
     WHERE auth_user_id = '00000000-0000-4000-8000-000000000013'),
    TRUE
);
INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, customer_right.id, actor.id
FROM public.app_user AS actor
JOIN public.app_user AS target
  ON target.auth_user_id = '00000000-0000-4000-8000-000000000011'
JOIN public.rights AS customer_right ON customer_right.code = 'CUSTOMER_ADD'
WHERE actor.auth_user_id = '00000000-0000-4000-8000-000000000013';

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT FROM public.app_user
     WHERE auth_user_id = '00000000-0000-4000-8000-000000000011'),
    TRUE
);
INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, customer_right.id, actor.id
FROM public.app_user AS actor
JOIN public.app_user AS target
  ON target.auth_user_id IN (
      '00000000-0000-4000-8000-000000000014',
      '00000000-0000-4000-8000-000000000016',
      '00000000-0000-4000-8000-000000000017',
      '00000000-0000-4000-8000-000000000018',
      '00000000-0000-4000-8000-000000000019',
      '00000000-0000-4000-8000-000000000020'
  )
JOIN public.rights AS customer_right ON customer_right.code = 'CUSTOMER_ADD'
WHERE actor.auth_user_id = '00000000-0000-4000-8000-000000000011';

INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, product_right.id, actor.id
FROM public.app_user AS actor
JOIN public.app_user AS target
  ON target.auth_user_id IN (
      '00000000-0000-4000-8000-000000000014',
      '00000000-0000-4000-8000-000000000018',
      '00000000-0000-4000-8000-000000000019',
      '00000000-0000-4000-8000-000000000020'
  )
JOIN public.rights AS product_right ON product_right.code = 'PRODUCT_ADD'
WHERE actor.auth_user_id = '00000000-0000-4000-8000-000000000011';

UPDATE public.user_permission AS permission
SET status = 'Inactive'
FROM public.app_user AS account,
     public.rights AS customer_right
WHERE account.auth_user_id = '00000000-0000-4000-8000-000000000016'
  AND customer_right.code = 'CUSTOMER_ADD'
  AND permission.user_id = account.id
  AND permission.right_id = customer_right.id;

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT FROM public.app_user
     WHERE auth_user_id = '00000000-0000-4000-8000-000000000013'),
    TRUE
);
UPDATE public.app_user
SET status = 'Inactive'
WHERE auth_user_id = '00000000-0000-4000-8000-000000000017';
UPDATE public.app_user
SET is_blocked = TRUE
WHERE auth_user_id = '00000000-0000-4000-8000-000000000018';
UPDATE public.app_user
SET approval_status = 'Pending'
WHERE auth_user_id = '00000000-0000-4000-8000-000000000019';
UPDATE public.app_user
SET approval_status = 'Rejected'
WHERE auth_user_id = '00000000-0000-4000-8000-000000000020';

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.user_permission AS permission
        JOIN public.app_user AS account ON account.id = permission.user_id
        WHERE account.auth_user_id = '00000000-0000-4000-8000-000000000013'
    ) THEN
        RAISE EXCEPTION 'Superadmin must retain implicit access without a permission row';
    END IF;
END;
$$;

SELECT set_config(
    'test.expected_active_customer_count',
    (SELECT COUNT(*)::TEXT FROM public."CUSTOMER" WHERE status = 'Active'),
    TRUE
);
SELECT set_config(
    'test.expected_active_product_count',
    (SELECT COUNT(*)::TEXT FROM public."PRODUCT" WHERE status = 'Active'),
    TRUE
);
SELECT set_config('request.jwt.claim.role', 'service_role', TRUE);
SELECT set_config('request.jwt.claim.sub', '', TRUE);

SELECT COUNT(*) AS active_customer_count,
       COUNT(*) FILTER (WHERE status = 'Inactive') AS inactive_customer_count
FROM public.active_customers;

SELECT COUNT(*) AS active_product_count,
       COUNT(*) FILTER (WHERE status = 'Inactive') AS inactive_product_count
FROM public.active_products;

DO $$
DECLARE
    customer_count BIGINT;
    product_count BIGINT;
    expected_customer_count BIGINT;
    expected_product_count BIGINT;
BEGIN
    IF to_regclass('public.active_customers') IS NULL THEN
        RAISE EXCEPTION 'public.active_customers view is missing';
    END IF;
    IF to_regclass('public.active_products') IS NULL THEN
        RAISE EXCEPTION 'public.active_products view is missing';
    END IF;

    SELECT COUNT(*) INTO customer_count FROM public.active_customers;
    SELECT COUNT(*) INTO expected_customer_count
    FROM public."CUSTOMER"
    WHERE status = 'Active';
    IF customer_count <> expected_customer_count THEN
        RAISE EXCEPTION 'active_customers: expected % active rows, got %',
            expected_customer_count, customer_count;
    END IF;

    IF EXISTS (SELECT 1 FROM public.active_customers WHERE status <> 'Active') THEN
        RAISE EXCEPTION 'active_customers contains a non-active row';
    END IF;

    SELECT COUNT(*) INTO product_count FROM public.active_products;
    SELECT COUNT(*) INTO expected_product_count
    FROM public."PRODUCT"
    WHERE status = 'Active';
    IF product_count <> expected_product_count THEN
        RAISE EXCEPTION 'active_products: expected % active rows, got %',
            expected_product_count, product_count;
    END IF;

    IF EXISTS (SELECT 1 FROM public.active_products WHERE status <> 'Active') THEN
        RAISE EXCEPTION 'active_products contains a non-active row';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'CUSTOMER'
          AND indexname = 'idx_customer_name'
    ) THEN
        RAISE EXCEPTION 'idx_customer_name is missing';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE schemaname = 'public' AND tablename = 'PRODUCT'
          AND indexname = 'idx_product_name'
    ) THEN
        RAISE EXCEPTION 'idx_product_name is missing';
    END IF;
END;
$$;

SET ROLE anon;
SELECT set_config('request.jwt.claim.role', 'anon', TRUE);
SELECT set_config('request.jwt.claim.sub', '', TRUE);
DO $$
DECLARE
    customer_denied BOOLEAN := FALSE;
    product_denied BOOLEAN := FALSE;
BEGIN
    BEGIN
        PERFORM customer_id FROM public.active_customers LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN
        customer_denied := TRUE;
    END;
    IF NOT customer_denied THEN
        RAISE EXCEPTION 'anon unexpectedly read public.active_customers';
    END IF;

    BEGIN
        PERFORM product_id FROM public.active_products LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN
        product_denied := TRUE;
    END;
    IF NOT product_denied THEN
        RAISE EXCEPTION 'anon unexpectedly read public.active_products';
    END IF;
END;
$$;
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.role', 'authenticated', TRUE);
DO $$
DECLARE
    expected_customer_count BIGINT :=
        current_setting('test.expected_active_customer_count')::BIGINT;
    expected_product_count BIGINT :=
        current_setting('test.expected_active_product_count')::BIGINT;
    actual_customer_count BIGINT;
    actual_product_count BIGINT;
    exposed_customer_metadata_count BIGINT;
    exposed_product_metadata_count BIGINT;
    test_user RECORD;
BEGIN
    FOR test_user IN
        SELECT fixture.auth_user_id::UUID AS auth_user_id,
               fixture.role_name,
               fixture.can_read_customer_details,
               fixture.can_read_product_details
        FROM (VALUES
            ('00000000-0000-4000-8000-000000000011', 'Granted Admin', TRUE, TRUE),
            ('00000000-0000-4000-8000-000000000012', 'Admin without explicit grant', TRUE, TRUE),
            ('00000000-0000-4000-8000-000000000013', 'Superadmin', TRUE, TRUE),
            ('00000000-0000-4000-8000-000000000014', 'Granted User', TRUE, TRUE),
            ('00000000-0000-4000-8000-000000000015', 'Ungranted User', FALSE, FALSE),
            ('00000000-0000-4000-8000-000000000016', 'Inactive Grant User', FALSE, FALSE),
            ('00000000-0000-4000-8000-000000000017', 'Inactive User', FALSE, FALSE),
            ('00000000-0000-4000-8000-000000000018', 'Blocked User', FALSE, FALSE),
            ('00000000-0000-4000-8000-000000000019', 'Pending User', FALSE, FALSE),
            ('00000000-0000-4000-8000-000000000020', 'Rejected User', FALSE, FALSE)
        ) AS fixture(
            auth_user_id,
            role_name,
            can_read_customer_details,
            can_read_product_details
        )
    LOOP
        PERFORM set_config('request.jwt.claim.sub', test_user.auth_user_id::TEXT, TRUE);
        SELECT COUNT(*) INTO actual_customer_count
        FROM public.active_customers;
        SELECT COUNT(*) INTO actual_product_count
        FROM public.active_products;

        IF test_user.can_read_customer_details
           AND actual_customer_count <> expected_customer_count THEN
            RAISE EXCEPTION '% customer view count: expected %, got %',
                test_user.role_name, expected_customer_count, actual_customer_count;
        ELSIF NOT test_user.can_read_customer_details AND actual_customer_count <> 0 THEN
            RAISE EXCEPTION '% unexpectedly read active customer details',
                test_user.role_name;
        END IF;

        IF test_user.can_read_product_details
           AND actual_product_count <> expected_product_count THEN
            RAISE EXCEPTION '% product view count: expected %, got %',
                test_user.role_name, expected_product_count, actual_product_count;
        ELSIF NOT test_user.can_read_product_details AND actual_product_count <> 0 THEN
            RAISE EXCEPTION '% unexpectedly read active product details',
                test_user.role_name;
        END IF;
    END LOOP;

    PERFORM set_config(
        'request.jwt.claim.sub',
        '00000000-0000-4000-8000-000000000014',
        TRUE
    );
    SELECT COUNT(*) INTO exposed_customer_metadata_count
    FROM public.active_customers
    WHERE status IS NOT NULL OR stamp IS NOT NULL;
    SELECT COUNT(*) INTO exposed_product_metadata_count
    FROM public.active_products
    WHERE status IS NOT NULL OR stamp IS NOT NULL;
    IF exposed_customer_metadata_count <> 0
        OR exposed_product_metadata_count <> 0 THEN
        RAISE EXCEPTION 'Users unexpectedly read status or stamp metadata';
    END IF;
END;
$$;
SELECT set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', TRUE);
SELECT COUNT(*) AS authenticated_active_customer_count FROM public.active_customers;
SELECT COUNT(*) AS authenticated_active_product_count FROM public.active_products;
RESET ROLE;

SET ROLE service_role;
SELECT set_config('request.jwt.claim.role', 'service_role', TRUE);
SELECT set_config('request.jwt.claim.sub', '', TRUE);
SELECT COUNT(*) AS service_role_active_customer_count FROM public.active_customers;
SELECT COUNT(*) AS service_role_active_product_count FROM public.active_products;
RESET ROLE;

DO $$
DECLARE
    role_name TEXT;
    table_name TEXT;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated'] LOOP
        FOREACH table_name IN ARRAY ARRAY['public."CUSTOMER"', 'public."PRODUCT"'] LOOP
            IF has_table_privilege(role_name, table_name, 'SELECT') THEN
                RAISE EXCEPTION '% unexpectedly has direct SELECT on %',
                    role_name, table_name;
            END IF;
        END LOOP;
    END LOOP;

    FOREACH table_name IN ARRAY ARRAY['public."CUSTOMER"', 'public."PRODUCT"'] LOOP
        IF NOT has_table_privilege('service_role', table_name, 'SELECT') THEN
            RAISE EXCEPTION 'service_role must be able to read %', table_name;
        END IF;
    END LOOP;
END;
$$;

SET ROLE supabase_auth_admin;
DO $$
DECLARE
    result JSONB;
BEGIN
    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000011',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'authenticated' THEN
        RAISE EXCEPTION 'Eligible account did not retain the authenticated role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000011',
            'claims', '{"role":"service_role","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'authenticated' THEN
        RAISE EXCEPTION 'Eligible account inherited an elevated incoming role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000017',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'Inactive account did not receive the anon role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000019',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'Pending account did not receive the anon role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000020',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'Rejected account did not receive the anon role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000018',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'Blocked account did not receive the anon role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000014',
            'claims',
            '{"role":"authenticated","app_metadata":{"must_change_password":true}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'First-setup account did not receive the anon role';
    END IF;

    result := public.custom_access_token_hook(
        pg_catalog.jsonb_build_object(
            'user_id', '00000000-0000-4000-8000-000000000099',
            'claims', '{"role":"authenticated","app_metadata":{}}'::JSONB,
            'authentication_method', 'password'
        )
    );
    IF result #>> '{claims,role}' IS DISTINCT FROM 'anon' THEN
        RAISE EXCEPTION 'Account without a profile did not receive the anon role';
    END IF;
END;
$$;
RESET ROLE;

DO $$
BEGIN
    IF has_function_privilege(
        'anon',
        'public.custom_access_token_hook(jsonb)',
        'EXECUTE'
    ) OR has_function_privilege(
        'authenticated',
        'public.custom_access_token_hook(jsonb)',
        'EXECUTE'
    ) THEN
        RAISE EXCEPTION 'API roles must not execute the access-token hook';
    END IF;
END;
$$;

ROLLBACK;
