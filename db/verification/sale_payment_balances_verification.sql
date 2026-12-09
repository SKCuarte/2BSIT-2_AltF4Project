BEGIN;

INSERT INTO public."PRODUCT" (product_id, product_name, unit, status, stamp)
VALUES
    ('Q14101', 'Payment balance fixture', 'pc', 'Active', 'CREATED db_verification'),
    ('Q14102', 'Precision balance fixture', 'pc', 'Active', 'CREATED db_verification');

INSERT INTO public."PRICEHIST" (
    product_id, effective_date, unit_price, status, stamp
)
VALUES
    ('Q14101', '2025-01-01', 10.00, 'Active', 'CREATED db_verification'),
    ('Q14102', '2025-01-01', 10.01, 'Active', 'CREATED db_verification');

INSERT INTO public."SALES" (sale_id, sale_date, status, stamp)
VALUES
    ('Q141001', '2025-06-15', 'Inactive', 'CREATED db_verification'),
    ('Q141002', '2025-06-15', 'Active', 'CREATED db_verification'),
    ('Q141003', '2025-06-15', 'Active', 'CREATED db_verification'),
    ('Q141004', '2025-06-15', 'Active', 'CREATED db_verification'),
    ('Q141005', '2025-06-15', 'Active', 'CREATED db_verification'),
    ('Q141006', '2025-06-15', 'Active', 'CREATED db_verification');

INSERT INTO public."SALESDETAIL" (
    sale_id, product_id, quantity, status, stamp
)
VALUES
    ('Q141001', 'Q14101', 10.00, 'Active', 'CREATED db_verification'),
    ('Q141002', 'Q14102', 1.25, 'Active', 'CREATED db_verification'),
    ('Q141003', 'Q14101', 10.00, 'Active', 'CREATED db_verification'),
    ('Q141004', 'Q14101', 10.00, 'Active', 'CREATED db_verification'),
    ('Q141005', 'Q14101', 10.00, 'Active', 'CREATED db_verification'),
    ('Q141006', 'Q14101', 10.00, 'Active', 'CREATED db_verification');

INSERT INTO public."PAYMENT" (
    payment_id, sale_id, payment_date, payment_amount, status, stamp
)
VALUES
    ('Q141101', 'Q141002', '2025-06-16', 2.34, 'Active', 'CREATED db_verification'),
    ('Q141102', 'Q141003', '2025-06-16', 100.00, 'Active', 'CREATED db_verification'),
    ('Q141103', 'Q141004', '2025-06-16', 125.00, 'Active', 'CREATED db_verification'),
    ('Q141104', 'Q141005', '2025-06-16', 100.00, 'Inactive', 'CREATED db_verification'),
    ('Q141105', NULL, '2025-06-16', 7.00, 'Active', 'CREATED db_verification'),
    ('Q141106', 'Q141006', '2025-06-16', NULL, 'Active', 'CREATED db_verification');

DO $$
DECLARE
    unpaid RECORD;
    partial RECORD;
    paid RECORD;
    overpaid RECORD;
    inactive_payment RECORD;
    unknown_payment RECORD;
    zero_payment_rejected BOOLEAN := FALSE;
    negative_payment_rejected BOOLEAN := FALSE;
BEGIN
    IF (SELECT COUNT(*) FROM public.sale_payment_balances
        WHERE sale_id BETWEEN 'Q141001' AND 'Q141006') <> 6 THEN
        RAISE EXCEPTION 'Expected exactly one balance row for each of the six sales';
    END IF;

    IF (SELECT COUNT(*) FROM public.sale_payment_balances
        WHERE sale_id BETWEEN 'Q141001' AND 'Q141006')
       <> (SELECT COUNT(DISTINCT sale_id) FROM public.sale_payment_balances
           WHERE sale_id BETWEEN 'Q141001' AND 'Q141006') THEN
        RAISE EXCEPTION 'Sale payment balance view returned duplicate sale rows';
    END IF;

    SELECT * INTO unpaid
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141001';

    IF unpaid.sale_status <> 'Inactive'
       OR unpaid.sale_total <> 100.00
       OR unpaid.active_payments <> 0.00
       OR unpaid.balance <> 100.00
       OR unpaid.active_payment_count <> 0
       OR unpaid.inactive_payment_count <> 0
       OR unpaid.linked_payments <> '[]'::JSONB THEN
        RAISE EXCEPTION 'Unpaid sale or sale status was reported incorrectly: %',
            row_to_json(unpaid);
    END IF;

    SELECT * INTO partial
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141002';

    IF partial.sale_total <> 12.51
       OR partial.active_payments <> 2.34
       OR partial.balance <> 10.17
       OR partial.active_payment_count <> 1
       OR partial.linked_payments @> '[{"payment_id":"Q141101","status":"Active"}]'::JSONB
          IS NOT TRUE THEN
        RAISE EXCEPTION 'Partial balance or currency rounding was incorrect: %',
            row_to_json(partial);
    END IF;

    SELECT * INTO paid
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141003';

    IF paid.sale_total <> 100.00
       OR paid.active_payments <> 100.00
       OR paid.balance <> 0.00 THEN
        RAISE EXCEPTION 'Fully paid sale should have a zero balance: %',
            row_to_json(paid);
    END IF;

    SELECT * INTO overpaid
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141004';

    IF overpaid.sale_total <> 100.00
       OR overpaid.active_payments <> 125.00
       OR overpaid.balance <> -25.00 THEN
        RAISE EXCEPTION 'Overpayment must remain a negative balance: %',
            row_to_json(overpaid);
    END IF;

    SELECT * INTO inactive_payment
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141005';

    IF inactive_payment.sale_total <> 100.00
       OR inactive_payment.active_payments <> 0.00
       OR inactive_payment.balance <> 100.00
       OR inactive_payment.active_payment_count <> 0
       OR inactive_payment.inactive_payment_count <> 1
       OR inactive_payment.linked_payments @> '[{"payment_id":"Q141104","status":"Inactive"}]'::JSONB
          IS NOT TRUE THEN
        RAISE EXCEPTION 'Inactive payment incorrectly reduced balance or lost status: %',
            row_to_json(inactive_payment);
    END IF;

    SELECT * INTO unknown_payment
    FROM public.sale_payment_balances
    WHERE sale_id = 'Q141006';

    IF unknown_payment.active_payments IS NOT NULL
       OR unknown_payment.balance IS NOT NULL
       OR unknown_payment.unresolved_active_payment_count <> 1 THEN
        RAISE EXCEPTION 'NULL active payment amount must not produce a misleading balance: %',
            row_to_json(unknown_payment);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public."PAYMENT"
        WHERE payment_id = 'Q141105'
          AND sale_id IS NULL
          AND status = 'Active'
    ) OR EXISTS (
        SELECT 1
        FROM public.sale_payment_balances
        WHERE linked_payments @> '[{"payment_id":"Q141105"}]'::JSONB
    ) THEN
        RAISE EXCEPTION 'Unlinked payment was not left unapplied';
    END IF;

    BEGIN
        INSERT INTO public."PAYMENT" (
            payment_id, sale_id, payment_date, payment_amount, status, stamp
        )
        VALUES (
            'Q141107', 'Q141002', DATE '2025-06-16', 0,
            'Active', 'CREATED db_verification'
        );
    EXCEPTION
        WHEN check_violation THEN
            zero_payment_rejected := TRUE;
    END;

    IF NOT zero_payment_rejected THEN
        RAISE EXCEPTION 'A zero payment amount must be rejected';
    END IF;

    BEGIN
        INSERT INTO public."PAYMENT" (
            payment_id, sale_id, payment_date, payment_amount, status, stamp
        )
        VALUES (
            'Q141108', 'Q141002', DATE '2025-06-16', -0.01,
            'Active', 'CREATED db_verification'
        );
    EXCEPTION
        WHEN check_violation THEN
            negative_payment_rejected := TRUE;
    END;

    IF NOT negative_payment_rejected THEN
        RAISE EXCEPTION 'A negative payment amount must be rejected';
    END IF;

    IF NOT has_table_privilege('service_role', 'public.sale_payment_balances', 'SELECT')
       OR has_table_privilege('authenticated', 'public.sale_payment_balances', 'SELECT')
       OR has_table_privilege('authenticated', 'public."SALES"', 'SELECT')
       OR has_table_privilege('authenticated', 'public."PAYMENT"', 'SELECT') THEN
        RAISE EXCEPTION 'Payment balance view or base table access violates server-only permissions';
    END IF;
END;
$$;

ROLLBACK;
