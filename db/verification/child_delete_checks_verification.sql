-- Run after all migrations. Verifies that hard deletes respect existing child records.

BEGIN;

DO $$
DECLARE
    blocked BOOLEAN;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."SALES"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."CUSTOMER"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'SALES -> CUSTOMER must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."SALESDETAIL"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."PRODUCT"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'SALESDETAIL -> PRODUCT must use RESTRICT or NO ACTION';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public."PRICEHIST"'::REGCLASS
          AND contype = 'f'
          AND confrelid = 'public."PRODUCT"'::REGCLASS
          AND confdeltype IN ('r', 'a')
    ) THEN
        RAISE EXCEPTION 'PRICEHIST -> PRODUCT must use RESTRICT or NO ACTION';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."CUSTOMER"
        WHERE customer_id = 'C-999'
    ) OR EXISTS (
        SELECT 1
        FROM public."PRODUCT"
        WHERE product_id IN ('P-997', 'P-998', 'P-999')
    ) OR EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = 'T-998'
    ) THEN
        RAISE EXCEPTION 'Child-delete verification fixture IDs are already in use';
    END IF;

    INSERT INTO public."PRODUCT" (
        product_id, product_name, unit, status, stamp
    )
    VALUES
        ('P-997', 'Price History Verify', 'pcs', 'Inactive', 'VERIFICATION'),
        ('P-998', 'Sales Detail Verify', 'pcs', 'Inactive', 'VERIFICATION');

    INSERT INTO public."SALES" (sale_id, status, stamp)
    VALUES ('T-998', 'Inactive', 'VERIFICATION');

    INSERT INTO public."SALESDETAIL" (
        sale_id, product_id, quantity, status, stamp
    )
    VALUES ('T-998', 'P-998', 1, 'Inactive', 'VERIFICATION');

    INSERT INTO public."PRICEHIST" (
        effective_date, product_id, unit_price, status, stamp
    )
    VALUES ('2026-01-01', 'P-997', 1.00, 'Inactive', 'VERIFICATION');

    blocked := FALSE;
    BEGIN
        DELETE FROM public."CUSTOMER" WHERE customer_id = 'C-001';
    EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
        blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Customer C-001 with sales unexpectedly deleted';
    END IF;

    blocked := FALSE;
    BEGIN
        DELETE FROM public."PRODUCT" WHERE product_id = 'P-998';
    EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
        blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Product P-998 with only a sales-detail row unexpectedly deleted';
    END IF;

    blocked := FALSE;
    BEGIN
        DELETE FROM public."PRODUCT" WHERE product_id = 'P-997';
    EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
        blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Product P-997 with only a price-history row unexpectedly deleted';
    END IF;

    INSERT INTO public."CUSTOMER" (
        customer_id, customer_name, terms, status, stamp
    )
    VALUES (
        'C-999', 'No-Child Delete Verification',
        'COD', 'Inactive', 'VERIFICATION'
    );

    DELETE FROM public."CUSTOMER" WHERE customer_id = 'C-999';
    IF EXISTS (
        SELECT 1 FROM public."CUSTOMER" WHERE customer_id = 'C-999'
    ) THEN
        RAISE EXCEPTION 'Customer with no child records was not deleted';
    END IF;

    INSERT INTO public."PRODUCT" (
        product_id, product_name, unit, status, stamp
    )
    VALUES (
        'P-999', 'No-Child Delete Verification',
        'pcs', 'Inactive', 'VERIFICATION'
    );

    DELETE FROM public."PRODUCT" WHERE product_id = 'P-999';
    IF EXISTS (
        SELECT 1 FROM public."PRODUCT" WHERE product_id = 'P-999'
    ) THEN
        RAISE EXCEPTION 'Product with no child records was not deleted';
    END IF;
END;
$$;

ROLLBACK;
