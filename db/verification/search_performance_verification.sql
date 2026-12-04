-- Run after all migrations and seeds. Benchmark rows are rolled back.
BEGIN;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_extension
        WHERE extname = 'pg_trgm'
    ) THEN
        RAISE EXCEPTION 'pg_trgm extension is missing';
    END IF;

    IF (
        SELECT COUNT(*)
        FROM pg_indexes
        WHERE schemaname = 'public'
          AND indexname IN (
              'idx_customer_status_terms_name',
              'idx_product_status_unit_name',
              'idx_customer_search_name_trgm',
              'idx_customer_search_id_trgm',
              'idx_product_search_name_trgm',
              'idx_product_search_id_trgm'
          )
    ) <> 6 THEN
        RAISE EXCEPTION 'One or more Customer or Product search indexes are missing';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."CUSTOMER"
        WHERE customer_id BETWEEN 'X000000001' AND 'X000020000'
    ) OR EXISTS (
        SELECT 1
        FROM public."PRODUCT"
        WHERE product_id BETWEEN 'X00001' AND 'X20000'
    ) THEN
        RAISE EXCEPTION 'Search performance benchmark fixture IDs are already in use';
    END IF;
END;
$$;

ANALYZE public."CUSTOMER";
ANALYZE public."PRODUCT";

SELECT 'Seeded Customer search' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, customer_name, terms, status
FROM public."CUSTOMER"
WHERE status = 'Active'
  AND terms = 'Net 30'
  AND (
      customer_name ILIKE '%Acme%'
      OR customer_id ILIKE '%C-001%'
  )
ORDER BY customer_name, customer_id
LIMIT 25;

SELECT 'Seeded Product search' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT product_id, product_name, unit, status
FROM public."PRODUCT"
WHERE status = 'Active'
  AND unit = 'pcs'
  AND (
      product_name ILIKE '%Widget%'
      OR product_id ILIKE '%P-001%'
  )
ORDER BY product_name, product_id
LIMIT 25;

INSERT INTO public."CUSTOMER" (
    customer_id, customer_name, terms, status, stamp
)
SELECT
    'X' || lpad(series.n::TEXT, 9, '0'),
    'Benchmark Customer ' || series.n::TEXT,
    CASE series.n % 5
        WHEN 0 THEN 'Net 30'
        WHEN 1 THEN 'Net 45'
        WHEN 2 THEN 'COD'
        WHEN 3 THEN 'Prepaid'
        ELSE 'Net 15'
    END,
    CASE WHEN series.n % 4 = 0 THEN 'Inactive' ELSE 'Active' END,
    'VERIFICATION search benchmark'
FROM generate_series(1, 20000) AS series(n);

INSERT INTO public."PRODUCT" (
    product_id, product_name, unit, status, stamp
)
SELECT
    'X' || lpad(series.n::TEXT, 5, '0'),
    'Benchmark Product ' || series.n::TEXT,
    CASE series.n % 5
        WHEN 0 THEN 'pcs'
        WHEN 1 THEN 'ea'
        WHEN 2 THEN 'mtr'
        WHEN 3 THEN 'pkg'
        ELSE 'ltr'
    END,
    CASE WHEN series.n % 4 = 0 THEN 'Inactive' ELSE 'Active' END,
    'VERIFICATION search benchmark'
FROM generate_series(1, 20000) AS series(n);

ANALYZE public."CUSTOMER";
ANALYZE public."PRODUCT";

-- Probe the trigram access paths explicitly; filtered listing plans below use the normal planner.
SET LOCAL enable_seqscan = off;

SELECT 'Customer name substring index plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, customer_name
FROM public."CUSTOMER"
WHERE customer_name ILIKE '%Acme%';

SELECT 'Customer ID substring index plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, customer_name
FROM public."CUSTOMER"
WHERE customer_id ILIKE '%C-001%';

SELECT 'Product name substring index plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT product_id, product_name
FROM public."PRODUCT"
WHERE product_name ILIKE '%Widget%';

SELECT 'Product ID substring index plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT product_id, product_name
FROM public."PRODUCT"
WHERE product_id ILIKE '%P-001%';

SET LOCAL enable_seqscan = on;

SELECT 'Customer status and terms listing plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, customer_name, terms, status
FROM public."CUSTOMER"
WHERE status = 'Active'
  AND terms = 'Net 30'
ORDER BY customer_name, customer_id
LIMIT 25;

SELECT 'Product status and unit listing plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT product_id, product_name, unit, status
FROM public."PRODUCT"
WHERE status = 'Active'
  AND unit = 'pcs'
ORDER BY product_name, product_id
LIMIT 25;

SELECT 'Customer name-or-ID substring search plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT customer_id, customer_name, terms, status
FROM public."CUSTOMER"
WHERE status = 'Active'
  AND terms = 'Net 30'
  AND (
      customer_name ILIKE '%Acme%'
      OR customer_id ILIKE '%C-001%'
  )
ORDER BY customer_name, customer_id
LIMIT 25;

SELECT 'Product name-or-ID substring search plan' AS benchmark_case;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT product_id, product_name, unit, status
FROM public."PRODUCT"
WHERE status = 'Active'
  AND unit = 'pcs'
  AND (
      product_name ILIKE '%Widget%'
      OR product_id ILIKE '%P-001%'
  )
ORDER BY product_name, product_id
LIMIT 25;

ROLLBACK;
