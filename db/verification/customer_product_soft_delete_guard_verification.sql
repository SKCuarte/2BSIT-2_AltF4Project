-- Run after all migrations. Verify the lowercase soft-delete trigger behavior.
BEGIN;

DO $verification$
DECLARE
    test_customer_id CONSTANT VARCHAR(5) := 'ZC321';
    test_sales_id CONSTANT VARCHAR(8) := 'ZS032001';
    test_product_id CONSTANT VARCHAR(6) := 'ZP0321';
    customer_delete_blocked BOOLEAN := FALSE;
    customer_is_deleted BOOLEAN;
    child_is_deleted BOOLEAN;
    error_message TEXT;
    affected_count INTEGER;
BEGIN
    IF EXISTS (
        SELECT 1 FROM public.customer WHERE custno = test_customer_id
    ) OR EXISTS (
        SELECT 1 FROM public.sales WHERE transno = test_sales_id
    ) OR EXISTS (
        SELECT 1 FROM public.product WHERE prodcode = test_product_id
    ) THEN
        RAISE EXCEPTION 'Lowercase soft-delete verification fixture IDs are already in use';
    END IF;

    INSERT INTO public.customer (custno, custname)
    VALUES (test_customer_id, 'Soft Delete Verify');

    INSERT INTO public.sales (transno, custno)
    VALUES (test_sales_id, test_customer_id);

    BEGIN
        UPDATE public.customer
        SET is_deleted = TRUE
        WHERE custno = test_customer_id;
    EXCEPTION
        WHEN SQLSTATE 'P0001' THEN
            GET STACKED DIAGNOSTICS error_message = MESSAGE_TEXT;
            customer_delete_blocked := TRUE;
    END;

    IF NOT customer_delete_blocked
        OR error_message IS DISTINCT FROM
            'Cannot delete customer row: 1 active related record(s) still exist.' THEN
        RAISE EXCEPTION
            'Customer with an active Sales child must be blocked by trg_check_children()';
    END IF;

    SELECT customer.is_deleted, sales.is_deleted
    INTO customer_is_deleted, child_is_deleted
    FROM public.customer AS customer
    JOIN public.sales AS sales
      ON sales.custno = customer.custno
    WHERE customer.custno = test_customer_id
      AND sales.transno = test_sales_id;

    IF customer_is_deleted OR child_is_deleted THEN
        RAISE EXCEPTION
            'Blocked Customer soft delete changed the Customer or Sales child state';
    END IF;

    INSERT INTO public.product (prodcode, description, unit)
    VALUES (test_product_id, 'Soft Delete Verify', 'pc');

    INSERT INTO public.salesdetail (transno, prodcode, quantity)
    VALUES (test_sales_id, test_product_id, 1);

    INSERT INTO public.pricehist (effdate, prodcode, unitprice)
    VALUES (DATE '2026-01-01', test_product_id, 1.00);

    UPDATE public.product
    SET is_deleted = TRUE
    WHERE prodcode = test_product_id;
    GET DIAGNOSTICS affected_count = ROW_COUNT;

    IF affected_count <> 1 OR NOT EXISTS (
        SELECT 1
        FROM public.product
        WHERE prodcode = test_product_id
          AND is_deleted
    ) THEN
        RAISE EXCEPTION
            'Product soft delete must remain allowed with active child records';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.salesdetail
        WHERE transno = test_sales_id
          AND prodcode = test_product_id
          AND NOT is_deleted
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.pricehist
        WHERE prodcode = test_product_id
          AND NOT is_deleted
    ) THEN
        RAISE EXCEPTION
            'Product soft delete changed existing Sales Detail or Price History rows';
    END IF;
END;
$verification$;

ROLLBACK;
