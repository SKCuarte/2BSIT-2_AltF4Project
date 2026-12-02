-- Run after all migrations. Fixtures are rolled back only if this script uses a
-- transaction; the view/index checks themselves are read-only.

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
DO $$
DECLARE
    denied BOOLEAN := FALSE;
BEGIN
    BEGIN
        PERFORM customer_id FROM public.active_customers LIMIT 1;
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'anon unexpectedly read public.active_customers';
    END IF;
END;
$$;
SELECT COUNT(*) AS anon_active_product_count FROM public.active_products;
RESET ROLE;

SET ROLE authenticated;
SELECT COUNT(*) AS authenticated_active_customer_count FROM public.active_customers;
SELECT COUNT(*) AS authenticated_active_product_count FROM public.active_products;
RESET ROLE;

SET ROLE service_role;
SELECT COUNT(*) AS service_role_active_customer_count FROM public.active_customers;
SELECT COUNT(*) AS service_role_active_product_count FROM public.active_products;
RESET ROLE;

DO $$
DECLARE
    role_name TEXT;
    table_name TEXT;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
        FOREACH table_name IN ARRAY ARRAY['public."CUSTOMER"', 'public."PRODUCT"'] LOOP
            IF has_table_privilege(role_name, table_name, 'SELECT') THEN
                RAISE EXCEPTION '% unexpectedly has direct SELECT on %',
                    role_name, table_name;
            END IF;
        END LOOP;
    END LOOP;
END;
$$;
