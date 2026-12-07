-- Correct search indexes for the lowercase tables used by the current API.
-- Migration 027 targets a legacy uppercase schema and must remain unchanged.

DO $$
BEGIN
    IF to_regclass('public.customer') IS NULL
       OR to_regclass('public.product') IS NULL THEN
        RAISE EXCEPTION
            'Expected public.customer and public.product tables before creating search indexes';
    END IF;

    IF EXISTS (
        SELECT required.column_name
        FROM unnest(ARRAY[
            'custno', 'custname', 'address', 'payterm', 'is_deleted'
        ]) AS required(column_name)
        WHERE NOT EXISTS (
            SELECT 1
            FROM pg_attribute
            WHERE attrelid = to_regclass('public.customer')
              AND attname = required.column_name
              AND NOT attisdropped
        )
    ) THEN
        RAISE EXCEPTION
            'public.customer is missing columns required by the current schema';
    END IF;

    IF EXISTS (
        SELECT required.column_name
        FROM unnest(ARRAY[
            'prodcode', 'description', 'unit', 'is_deleted'
        ]) AS required(column_name)
        WHERE NOT EXISTS (
            SELECT 1
            FROM pg_attribute
            WHERE attrelid = to_regclass('public.product')
              AND attname = required.column_name
              AND NOT attisdropped
        )
    ) THEN
        RAISE EXCEPTION
            'public.product is missing columns required by the current schema';
    END IF;
END;
$$;

CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

DO $$
DECLARE
    customer_table OID := to_regclass('public.customer');
    product_table OID := to_regclass('public.product');
    customer_deleted_att SMALLINT;
    customer_key_att SMALLINT;
    customer_status_att SMALLINT;
    product_deleted_att SMALLINT;
    product_key_att SMALLINT;
    customer_index_columns SMALLINT[];
    customer_index_name TEXT;
    index_is_equivalent BOOLEAN;
    trigram_schema NAME;
    trigram_namespace OID;
    search_index RECORD;
    search_table OID;
    search_column_att SMALLINT;
BEGIN
    SELECT namespace.nspname, namespace.oid
    INTO STRICT trigram_schema, trigram_namespace
    FROM pg_extension AS extension
    JOIN pg_namespace AS namespace
      ON namespace.oid = extension.extnamespace
    WHERE extension.extname = 'pg_trgm';

    SELECT attnum INTO STRICT customer_deleted_att
    FROM pg_attribute
    WHERE attrelid = customer_table
      AND attname = 'is_deleted'
      AND NOT attisdropped;
    SELECT attnum INTO STRICT customer_key_att
    FROM pg_attribute
    WHERE attrelid = customer_table
      AND attname = 'custno'
      AND NOT attisdropped;
    SELECT attnum INTO customer_status_att
    FROM pg_attribute
    WHERE attrelid = customer_table
      AND attname = 'status'
      AND NOT attisdropped;

    SELECT attnum INTO STRICT product_deleted_att
    FROM pg_attribute
    WHERE attrelid = product_table
      AND attname = 'is_deleted'
      AND NOT attisdropped;
    SELECT attnum INTO STRICT product_key_att
    FROM pg_attribute
    WHERE attrelid = product_table
      AND attname = 'prodcode'
      AND NOT attisdropped;

    IF customer_status_att IS NULL THEN
        customer_index_columns :=
            ARRAY[customer_deleted_att, customer_key_att];
        customer_index_name := 'idx_customer_list_deleted_custno';
    ELSE
        customer_index_columns :=
            ARRAY[customer_deleted_att, customer_status_att, customer_key_att];
        customer_index_name := 'idx_customer_list_deleted_status_custno';
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_index AS index_info
        JOIN pg_class AS index_relation
          ON index_relation.oid = index_info.indexrelid
        JOIN pg_am AS access_method
          ON access_method.oid = index_relation.relam
        WHERE index_info.indrelid = customer_table
          AND access_method.amname = 'btree'
          AND index_info.indisvalid
          AND index_info.indisready
          AND index_info.indpred IS NULL
          AND index_info.indexprs IS NULL
          AND index_info.indnkeyatts >= cardinality(customer_index_columns)
          AND NOT EXISTS (
              SELECT 1
              FROM unnest(customer_index_columns)
                   WITH ORDINALITY AS expected(attnum, position)
              WHERE index_info.indkey[(expected.position - 1)::INTEGER]
                    <> expected.attnum
                 OR (index_info.indoption[(expected.position - 1)::INTEGER] & 1) <> 0
          )
    )
    INTO index_is_equivalent;

    IF NOT index_is_equivalent THEN
        IF to_regclass(format('public.%I', customer_index_name)) IS NOT NULL THEN
            RAISE EXCEPTION
                'Index name % exists but is not equivalent to the required Customer listing index',
                customer_index_name;
        END IF;

        IF customer_status_att IS NULL THEN
            EXECUTE format(
                'CREATE INDEX %I ON public.customer (is_deleted, custno)',
                customer_index_name
            );
        ELSE
            EXECUTE format(
                'CREATE INDEX %I ON public.customer (is_deleted, status, custno)',
                customer_index_name
            );
        END IF;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM pg_index AS index_info
        JOIN pg_class AS index_relation
          ON index_relation.oid = index_info.indexrelid
        JOIN pg_am AS access_method
          ON access_method.oid = index_relation.relam
        WHERE index_info.indrelid = product_table
          AND access_method.amname = 'btree'
          AND index_info.indisvalid
          AND index_info.indisready
          AND index_info.indpred IS NULL
          AND index_info.indexprs IS NULL
          AND index_info.indnkeyatts >= 2
          AND index_info.indkey[0] = product_deleted_att
          AND index_info.indkey[1] = product_key_att
          AND (index_info.indoption[0] & 1) = 0
          AND (index_info.indoption[1] & 1) = 0
    )
    INTO index_is_equivalent;

    IF NOT index_is_equivalent THEN
        IF to_regclass('public.idx_product_list_deleted_prodcode') IS NOT NULL THEN
            RAISE EXCEPTION
                'Index name idx_product_list_deleted_prodcode exists but is not equivalent to the required Product listing index';
        END IF;

        CREATE INDEX idx_product_list_deleted_prodcode
            ON public.product (is_deleted, prodcode);
    END IF;

    -- Short, low-cardinality payterm and unit values do not benefit from trigram indexes.
    FOR search_index IN
        SELECT *
        FROM (VALUES
            ('customer', 'custno', 'idx_customer_search_custno_trgm'),
            ('customer', 'custname', 'idx_customer_search_custname_trgm'),
            ('customer', 'address', 'idx_customer_search_address_trgm'),
            ('product', 'prodcode', 'idx_product_search_prodcode_trgm'),
            ('product', 'description', 'idx_product_search_description_trgm')
        ) AS search_indexes(table_name, column_name, index_name)
    LOOP
        search_table := to_regclass(format('public.%I', search_index.table_name));
        SELECT attnum INTO STRICT search_column_att
        FROM pg_attribute
        WHERE attrelid = search_table
          AND attname = search_index.column_name
          AND NOT attisdropped;

        SELECT EXISTS (
            SELECT 1
            FROM pg_index AS index_info
            JOIN pg_class AS index_relation
              ON index_relation.oid = index_info.indexrelid
            JOIN pg_am AS access_method
              ON access_method.oid = index_relation.relam
            JOIN pg_opclass AS operator_class
              ON operator_class.oid = index_info.indclass[0]
            WHERE index_info.indrelid = search_table
              AND access_method.amname = 'gin'
              AND index_info.indisvalid
              AND index_info.indisready
              AND index_info.indpred IS NULL
              AND index_info.indexprs IS NULL
              AND index_info.indnkeyatts = 1
              AND index_info.indkey[0] = search_column_att
              AND operator_class.opcname = 'gin_trgm_ops'
              AND operator_class.opcnamespace = trigram_namespace
        )
        INTO index_is_equivalent;

        IF NOT index_is_equivalent THEN
            IF to_regclass(format('public.%I', search_index.index_name)) IS NOT NULL THEN
                RAISE EXCEPTION
                    'Index name % exists but is not an equivalent trigram index',
                    search_index.index_name;
            END IF;

            EXECUTE format(
                'CREATE INDEX %I ON public.%I USING GIN (%I %I.gin_trgm_ops)',
                search_index.index_name,
                search_index.table_name,
                search_index.column_name,
                trigram_schema
            );
        END IF;
    END LOOP;
END;
$$;
