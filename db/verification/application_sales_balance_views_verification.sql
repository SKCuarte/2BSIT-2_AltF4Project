BEGIN;

SELECT pg_catalog.set_config('app.username', 'db_verification', TRUE);

INSERT INTO public.customer (custno, custname, payterm, status)
VALUES
    ('BV001', 'Balance Customer 1', 'COD', 'Active'),
    ('BV002', 'Balance Customer 2', 'COD', 'Active'),
    ('BV003', 'Balance Customer 3', 'COD', 'Active');
UPDATE public.customer
SET status = 'Inactive'
WHERE custno = 'BV003';

INSERT INTO public.product (prodcode, description, unit)
VALUES
    ('BV0001', 'Balance fixture', 'pc'),
    ('BV0002', 'Deleted detail fixture', 'pc'),
    ('BV0003', 'Missing price fixture', 'pc');

INSERT INTO public.pricehist (effdate, prodcode, unitprice, status)
VALUES
    ('2020-01-01', 'BV0001', 10.00, 'Active'),
    ('2025-01-01', 'BV0001', 12.00, 'Active');
UPDATE public.pricehist
SET is_deleted = TRUE
WHERE effdate = '2025-01-01'
  AND prodcode = 'BV0001';
DO $price_fixture$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.pricehist
        WHERE effdate = '2025-01-01'
          AND prodcode = 'BV0001'
          AND status = 'Inactive'
          AND is_deleted
    ) THEN
        RAISE EXCEPTION 'Historical price fixture must be inactive';
    END IF;
END;
$price_fixture$;

INSERT INTO public.sales (transno, salesdate, custno, status)
VALUES
    ('TR999901', '2025-06-15', 'BV001', 'Active'),
    ('TR999902', '2025-06-15', 'BV001', 'Active'),
    ('TR999903', '2025-06-15', 'BV001', 'Active'),
    ('TR999904', '2025-06-15', 'BV001', 'Active'),
    ('TR999905', '2025-06-15', 'BV001', 'Active'),
    ('TR999906', '2025-06-15', NULL, 'Active'),
    ('TR999907', '2025-06-15', 'BV002', 'Active');
UPDATE public.sales
SET status = 'Inactive'
WHERE transno = 'TR999905';

INSERT INTO public.salesdetail (transno, prodcode, quantity)
VALUES
    ('TR999901', 'BV0001', 1.00),
    ('TR999902', 'BV0001', 2.00),
    ('TR999902', 'BV0002', 1.00),
    ('TR999903', 'BV0001', 1.00),
    ('TR999904', 'BV0001', 1.00),
    ('TR999905', 'BV0001', 1.00),
    ('TR999906', 'BV0001', 1.00),
    ('TR999907', 'BV0003', 1.00);

UPDATE public.salesdetail
SET is_deleted = TRUE
WHERE transno = 'TR999902'
  AND prodcode = 'BV0002';

INSERT INTO public.payment (orno, paydate, amount, transno, status)
VALUES
    ('OR999901', '2025-06-16', 5.00, 'TR999902', 'Active'),
    ('OR999902', '2025-06-16', 9.00, 'TR999902', 'Inactive'),
    ('OR999903', '2025-06-16', 12.00, 'TR999903', 'Active'),
    ('OR999904', '2025-06-16', 20.00, 'TR999904', 'Active'),
    ('OR999905', '2025-06-16', 12.00, 'TR999905', 'Active'),
    ('OR999906', '2025-06-16', 3.00, NULL, 'Active');
UPDATE public.payment
SET status = 'Inactive'
WHERE orno = 'OR999902';

DO $verification$
DECLARE
    unpaid RECORD;
    partial RECORD;
    fully_paid RECORD;
    overpaid RECORD;
    inactive_sale RECORD;
    customer_one RECORD;
    unresolved_customer RECORD;
    inactive_customer RECORD;
BEGIN
    IF (
        SELECT COUNT(*)
        FROM public.sales_transaction_balances
        WHERE transno BETWEEN 'TR999901' AND 'TR999907'
    ) <> 7 THEN
        RAISE EXCEPTION 'Expected one transaction balance per fixture sale';
    END IF;

    SELECT * INTO unpaid
    FROM public.sales_transaction_balances
    WHERE transno = 'TR999901';
    IF unpaid.sale_total <> 12.00
       OR unpaid.total_active_payments <> 0.00
       OR unpaid.outstanding_balance <> 12.00 THEN
        RAISE EXCEPTION 'Unpaid sale balance was incorrect: %', row_to_json(unpaid);
    END IF;

    SELECT * INTO partial
    FROM public.sales_transaction_balances
    WHERE transno = 'TR999902';
    IF partial.sale_total <> 24.00
       OR partial.total_active_payments <> 5.00
       OR partial.outstanding_balance <> 19.00
       OR partial.active_payment_count <> 1
       OR partial.inactive_payment_count <> 1
       OR partial.unresolved_price_line_count <> 0 THEN
        RAISE EXCEPTION 'Partial balance, inactive payment, or deleted detail was incorrect: %',
            row_to_json(partial);
    END IF;

    SELECT * INTO fully_paid
    FROM public.sales_transaction_balances
    WHERE transno = 'TR999903';
    IF fully_paid.sale_total <> 12.00
       OR fully_paid.total_active_payments <> 12.00
       OR fully_paid.outstanding_balance <> 0.00 THEN
        RAISE EXCEPTION 'Fully paid sale balance was incorrect: %',
            row_to_json(fully_paid);
    END IF;

    SELECT * INTO overpaid
    FROM public.sales_transaction_balances
    WHERE transno = 'TR999904';
    IF overpaid.sale_total <> 12.00
       OR overpaid.total_active_payments <> 20.00
       OR overpaid.outstanding_balance <> -8.00 THEN
        RAISE EXCEPTION 'Overpayment must remain a negative balance: %',
            row_to_json(overpaid);
    END IF;

    SELECT * INTO inactive_sale
    FROM public.sales_transaction_balances
    WHERE transno = 'TR999905';
    IF inactive_sale.sale_status <> 'Inactive'
       OR inactive_sale.total_active_payments <> 0.00
       OR inactive_sale.outstanding_balance <> 12.00 THEN
        RAISE EXCEPTION 'Inactive transaction should remain visible with its derived balance: %',
            row_to_json(inactive_sale);
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.sales_transaction_balances
        WHERE transno = 'TR999906'
          AND custno IS NULL
          AND outstanding_balance = 12.00
    ) THEN
        RAISE EXCEPTION 'Customerless transaction should remain in transaction balances';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.sales_transaction_balances
        WHERE transno = 'TR999907'
          AND sale_total IS NULL
          AND total_active_payments = 0.00
          AND outstanding_balance IS NULL
          AND unresolved_price_line_count = 1
    ) THEN
        RAISE EXCEPTION 'Missing historical price must leave the sale unresolved';
    END IF;

    SELECT * INTO customer_one
    FROM public.customer_sales_balances
    WHERE custno = 'BV001';
    IF customer_one.active_sale_count <> 4
       OR customer_one.unresolved_sale_count <> 0
       OR customer_one.outstanding_balance <> 23.00 THEN
        RAISE EXCEPTION 'Customer balance must sum only linked active sales: %',
            row_to_json(customer_one);
    END IF;

    SELECT * INTO unresolved_customer
    FROM public.customer_sales_balances
    WHERE custno = 'BV002';
    IF unresolved_customer.active_sale_count <> 1
       OR unresolved_customer.unresolved_sale_count <> 1
       OR unresolved_customer.outstanding_balance IS NOT NULL THEN
        RAISE EXCEPTION 'Unresolved sale must keep customer balance unresolved: %',
            row_to_json(unresolved_customer);
    END IF;

    SELECT * INTO inactive_customer
    FROM public.customer_sales_balances
    WHERE custno = 'BV003';
    IF inactive_customer.customer_status <> 'Inactive'
       OR inactive_customer.active_sale_count <> 0
       OR inactive_customer.outstanding_balance <> 0.00 THEN
        RAISE EXCEPTION 'Customer view must preserve inactive customers with zero sales: %',
            row_to_json(inactive_customer);
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.customer_sales_balances
        WHERE custno = 'BV001'
          AND outstanding_balance = 35.00
    ) THEN
        RAISE EXCEPTION 'Inactive sale was incorrectly included in customer balance';
    END IF;

    IF NOT has_table_privilege(
        'service_role', 'public.sales_transaction_balances', 'SELECT'
    ) OR NOT has_table_privilege(
        'service_role', 'public.customer_sales_balances', 'SELECT'
    ) OR NOT has_table_privilege(
        'service_role', 'public.application_sales_line_amounts', 'SELECT'
    ) OR has_table_privilege(
        'authenticated', 'public.sales_transaction_balances', 'SELECT'
    ) OR has_table_privilege(
        'authenticated', 'public.customer_sales_balances', 'SELECT'
    ) OR has_table_privilege(
        'authenticated', 'public.application_sales_line_amounts', 'SELECT'
    ) OR has_table_privilege(
        'anon', 'public.sales_transaction_balances', 'SELECT'
    ) OR has_table_privilege(
        'anon', 'public.customer_sales_balances', 'SELECT'
    ) OR has_table_privilege(
        'anon', 'public.application_sales_line_amounts', 'SELECT'
    ) THEN
        RAISE EXCEPTION 'Application balance views must remain server-role-only';
    END IF;
END;
$verification$;

ROLLBACK;
