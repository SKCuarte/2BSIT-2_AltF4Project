CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

CREATE INDEX IF NOT EXISTS idx_customer_status_terms_name
    ON public."CUSTOMER" (status, terms, customer_name, customer_id);
CREATE INDEX IF NOT EXISTS idx_product_status_unit_name
    ON public."PRODUCT" (status, unit, product_name, product_id);

COMMENT ON INDEX public.idx_customer_status_terms_name IS
    'Supports active Customer listing filtered by status and payment terms, ordered by name and ID.';
COMMENT ON INDEX public.idx_product_status_unit_name IS
    'Supports active Product listing filtered by status and unit, ordered by name and ID.';

DO $$
DECLARE
    trigram_schema NAME;
BEGIN
    SELECT namespace.nspname
    INTO STRICT trigram_schema
    FROM pg_extension AS extension
    JOIN pg_namespace AS namespace
      ON namespace.oid = extension.extnamespace
    WHERE extension.extname = 'pg_trgm';

    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_customer_search_name_trgm
         ON public."CUSTOMER" USING GIN ((customer_name::TEXT) %I.gin_trgm_ops)',
        trigram_schema
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_customer_search_id_trgm
         ON public."CUSTOMER" USING GIN ((customer_id::TEXT) %I.gin_trgm_ops)',
        trigram_schema
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_product_search_name_trgm
         ON public."PRODUCT" USING GIN ((product_name::TEXT) %I.gin_trgm_ops)',
        trigram_schema
    );
    EXECUTE format(
        'CREATE INDEX IF NOT EXISTS idx_product_search_id_trgm
         ON public."PRODUCT" USING GIN ((product_id::TEXT) %I.gin_trgm_ops)',
        trigram_schema
    );
END;
$$;

COMMENT ON INDEX public.idx_customer_search_name_trgm IS
    'Supports case-insensitive substring searches on Customer names.';
COMMENT ON INDEX public.idx_customer_search_id_trgm IS
    'Supports case-insensitive substring searches on Customer IDs.';
COMMENT ON INDEX public.idx_product_search_name_trgm IS
    'Supports case-insensitive substring searches on Product names.';
COMMENT ON INDEX public.idx_product_search_id_trgm IS
    'Supports case-insensitive substring searches on Product IDs.';
