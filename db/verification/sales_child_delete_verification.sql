-- Run after all migrations in a disposable local/test database.
-- Verifies linked sale details and payments prevent hard deletion; all fixtures roll back.
BEGIN;

DO $verification$
DECLARE
    product_fixture CONSTANT VARCHAR(6) := 'R14401';
    detail_sale_fixture CONSTANT VARCHAR(8) := 'R144D01';
    payment_sale_fixture CONSTANT VARCHAR(8) := 'R144P01';
    combined_sale_fixture CONSTANT VARCHAR(8) := 'R144B01';
    detail_payment_fixture CONSTANT VARCHAR(8) := 'RP144001';
    combined_payment_fixture CONSTANT VARCHAR(8) := 'RB144001';
    detail_fk_count INTEGER;
    payment_fk_count INTEGER;
    detail_delete_safe BOOLEAN;
    payment_delete_safe BOOLEAN;
    delete_blocked BOOLEAN;
    details_before JSONB;
    payments_before JSONB;
BEGIN
    SELECT COUNT(*), pg_catalog.bool_and(constraint_info.confdeltype IN ('r', 'a'))
    INTO detail_fk_count, detail_delete_safe
    FROM pg_catalog.pg_constraint AS constraint_info
    WHERE constraint_info.conrelid = 'public."SALESDETAIL"'::REGCLASS
      AND constraint_info.confrelid = 'public."SALES"'::REGCLASS
      AND constraint_info.contype = 'f'
      AND pg_catalog.cardinality(constraint_info.conkey) = 1
      AND pg_catalog.cardinality(constraint_info.confkey) = 1
      AND constraint_info.conkey = ARRAY[
          (
              SELECT attribute.attnum
              FROM pg_catalog.pg_attribute AS attribute
              WHERE attribute.attrelid = 'public."SALESDETAIL"'::REGCLASS
                AND attribute.attname = 'sale_id'
                AND NOT attribute.attisdropped
          )
      ]::SMALLINT[]
      AND constraint_info.confkey = ARRAY[
          (
              SELECT attribute.attnum
              FROM pg_catalog.pg_attribute AS attribute
              WHERE attribute.attrelid = 'public."SALES"'::REGCLASS
                AND attribute.attname = 'sale_id'
                AND NOT attribute.attisdropped
          )
      ]::SMALLINT[];

    SELECT COUNT(*), pg_catalog.bool_and(constraint_info.confdeltype IN ('r', 'a'))
    INTO payment_fk_count, payment_delete_safe
    FROM pg_catalog.pg_constraint AS constraint_info
    WHERE constraint_info.conrelid = 'public."PAYMENT"'::REGCLASS
      AND constraint_info.confrelid = 'public."SALES"'::REGCLASS
      AND constraint_info.contype = 'f'
      AND pg_catalog.cardinality(constraint_info.conkey) = 1
      AND pg_catalog.cardinality(constraint_info.confkey) = 1
      AND constraint_info.conkey = ARRAY[
          (
              SELECT attribute.attnum
              FROM pg_catalog.pg_attribute AS attribute
              WHERE attribute.attrelid = 'public."PAYMENT"'::REGCLASS
                AND attribute.attname = 'sale_id'
                AND NOT attribute.attisdropped
          )
      ]::SMALLINT[]
      AND constraint_info.confkey = ARRAY[
          (
              SELECT attribute.attnum
              FROM pg_catalog.pg_attribute AS attribute
              WHERE attribute.attrelid = 'public."SALES"'::REGCLASS
                AND attribute.attname = 'sale_id'
                AND NOT attribute.attisdropped
          )
      ]::SMALLINT[];

    IF detail_fk_count <> 1 OR detail_delete_safe IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION
            'SALESDETAIL.sale_id must reference SALES.sale_id with RESTRICT or NO ACTION';
    END IF;

    IF payment_fk_count <> 1 OR payment_delete_safe IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION
            'PAYMENT.sale_id must reference SALES.sale_id with RESTRICT or NO ACTION';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public."PRODUCT"
        WHERE product_id = product_fixture
    ) OR EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id IN (
            detail_sale_fixture, payment_sale_fixture, combined_sale_fixture
        )
    ) OR EXISTS (
        SELECT 1
        FROM public."SALESDETAIL"
        WHERE sale_id IN (detail_sale_fixture, combined_sale_fixture)
    ) OR EXISTS (
        SELECT 1
        FROM public."PAYMENT"
        WHERE payment_id IN (
            detail_payment_fixture, combined_payment_fixture, 'RP144002'
        )
           OR sale_id IN (payment_sale_fixture, combined_sale_fixture)
    ) THEN
        RAISE EXCEPTION 'Sales child-delete verification fixture IDs are already in use';
    END IF;

    INSERT INTO public."PRODUCT" (
        product_id, product_name, unit, status, stamp
    )
    VALUES (product_fixture, 'Sales Delete Verify', 'pcs', 'Active', 'VERIFICATION');

    INSERT INTO public."SALES" (sale_id, sale_date, status, stamp)
    VALUES
        (detail_sale_fixture, DATE '2026-12-09', 'Active', 'VERIFICATION'),
        (payment_sale_fixture, DATE '2026-12-09', 'Active', 'VERIFICATION'),
        (combined_sale_fixture, DATE '2026-12-09', 'Active', 'VERIFICATION');

    INSERT INTO public."SALESDETAIL" (
        sale_id, product_id, quantity, status, stamp
    )
    VALUES
        (detail_sale_fixture, product_fixture, 1, 'Active', 'VERIFICATION active detail'),
        (combined_sale_fixture, product_fixture, 2, 'Inactive', 'VERIFICATION inactive detail');

    INSERT INTO public."PAYMENT" (
        payment_id, sale_id, payment_date, payment_amount, status, stamp
    )
    VALUES
        (detail_payment_fixture, combined_sale_fixture, DATE '2026-12-09', 2, 'Inactive', 'VERIFICATION inactive payment'),
        (combined_payment_fixture, combined_sale_fixture, DATE '2026-12-10', 3, 'Inactive', 'VERIFICATION inactive payment'),
        ('RP144002', payment_sale_fixture, DATE '2026-12-09', 4, 'Active', 'VERIFICATION active payment');

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = detail_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked OR NOT EXISTS (
        SELECT 1
        FROM public."SALESDETAIL"
        WHERE sale_id = detail_sale_fixture
          AND status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = detail_sale_fixture
    ) THEN
        RAISE EXCEPTION 'A sale referenced by an active detail must be preserved';
    END IF;

    UPDATE public."SALESDETAIL"
    SET status = 'Inactive',
        stamp = 'VERIFICATION inactive detail'
    WHERE sale_id = detail_sale_fixture;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = detail_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked OR NOT EXISTS (
        SELECT 1
        FROM public."SALESDETAIL"
        WHERE sale_id = detail_sale_fixture
          AND status = 'Inactive'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = detail_sale_fixture
    ) THEN
        RAISE EXCEPTION 'An inactive sale detail must still prevent physical sale deletion';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = payment_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked OR NOT EXISTS (
        SELECT 1
        FROM public."PAYMENT"
        WHERE sale_id = payment_sale_fixture
          AND status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = payment_sale_fixture
    ) THEN
        RAISE EXCEPTION 'A sale referenced by an active payment must be preserved';
    END IF;

    UPDATE public."PAYMENT"
    SET status = 'Inactive',
        stamp = 'VERIFICATION inactive payment'
    WHERE sale_id = payment_sale_fixture;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = payment_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked OR NOT EXISTS (
        SELECT 1
        FROM public."PAYMENT"
        WHERE sale_id = payment_sale_fixture
          AND status = 'Inactive'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = payment_sale_fixture
    ) THEN
        RAISE EXCEPTION 'An inactive payment must still prevent physical sale deletion';
    END IF;

    SELECT COALESCE(
        pg_catalog.jsonb_agg(pg_catalog.to_jsonb(detail) ORDER BY detail.product_id),
        '[]'::JSONB
    )
    INTO details_before
    FROM public."SALESDETAIL" AS detail
    WHERE detail.sale_id = combined_sale_fixture;

    SELECT COALESCE(
        pg_catalog.jsonb_agg(pg_catalog.to_jsonb(payment) ORDER BY payment.payment_id),
        '[]'::JSONB
    )
    INTO payments_before
    FROM public."PAYMENT" AS payment
    WHERE payment.sale_id = combined_sale_fixture;

    IF pg_catalog.jsonb_array_length(details_before) <> 1
       OR pg_catalog.jsonb_array_length(payments_before) <> 2 THEN
        RAISE EXCEPTION 'Combined sale fixture must contain details and payments';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = combined_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked THEN
        RAISE EXCEPTION 'A sale with both details and payments must not be physically deleted';
    END IF;

    UPDATE public."SALES"
    SET status = 'Inactive',
        stamp = 'VERIFICATION inactive sale'
    WHERE sale_id = combined_sale_fixture;

    IF NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = combined_sale_fixture
          AND status = 'Inactive'
    ) OR details_before IS DISTINCT FROM (
        SELECT COALESCE(
            pg_catalog.jsonb_agg(pg_catalog.to_jsonb(detail) ORDER BY detail.product_id),
            '[]'::JSONB
        )
        FROM public."SALESDETAIL" AS detail
        WHERE detail.sale_id = combined_sale_fixture
    ) OR payments_before IS DISTINCT FROM (
        SELECT COALESCE(
            pg_catalog.jsonb_agg(pg_catalog.to_jsonb(payment) ORDER BY payment.payment_id),
            '[]'::JSONB
        )
        FROM public."PAYMENT" AS payment
        WHERE payment.sale_id = combined_sale_fixture
    ) THEN
        RAISE EXCEPTION 'Marking a sale Inactive must preserve its linked detail and payment rows';
    END IF;

    delete_blocked := FALSE;
    BEGIN
        DELETE FROM public."SALES"
        WHERE sale_id = combined_sale_fixture;
    EXCEPTION
        WHEN restrict_violation OR foreign_key_violation THEN
            delete_blocked := TRUE;
    END;
    IF NOT delete_blocked OR NOT EXISTS (
        SELECT 1
        FROM public."SALES"
        WHERE sale_id = combined_sale_fixture
          AND status = 'Inactive'
    ) THEN
        RAISE EXCEPTION
            'Inactive sale history with linked children must remain protected from physical deletion';
    END IF;
END;
$verification$;

ROLLBACK;
