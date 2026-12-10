-- Derive transaction and customer balances for the lowercase application schema.
DO $preflight$
BEGIN
    IF pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.salesdetail') IS NULL
        OR pg_catalog.to_regclass('public.payment') IS NULL
        OR pg_catalog.to_regclass('public.pricehist') IS NULL
        OR pg_catalog.to_regclass('public.customer') IS NULL
        OR pg_catalog.to_regclass('public.application_sales_line_amounts') IS NOT NULL
        OR pg_catalog.to_regrole('service_role') IS NULL THEN
        RAISE EXCEPTION
            'Application balance views require the lowercase Sales schema and service_role, and must not already exist';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_roles
        WHERE rolname = 'service_role'
          AND rolbypassrls
    ) THEN
        RAISE EXCEPTION
            'Application balance views require the server-only service_role';
    END IF;

    IF pg_catalog.to_regclass('public.sales_transaction_balances') IS NOT NULL
        OR pg_catalog.to_regclass('public.customer_sales_balances') IS NOT NULL THEN
        RAISE EXCEPTION
            'Application balance views already exist; refusing to replace them';
    END IF;
END;
$preflight$;

CREATE VIEW public.application_sales_line_amounts
WITH (security_invoker = true)
AS
WITH priced_lines AS (
    SELECT
        detail.transno,
        sale.salesdate,
        sale.status AS sale_status,
        detail.prodcode,
        detail.quantity,
        CASE
            WHEN detail.is_deleted THEN 'Inactive'
            ELSE 'Active'
        END AS detail_status,
        price.effdate AS price_effective_date,
        price.unitprice AS resolved_unit_price,
        price.status AS price_history_status,
        detail.quantity * price.unitprice AS line_amount
    FROM public.salesdetail AS detail
    JOIN public.sales AS sale
      ON sale.transno = detail.transno
    LEFT JOIN LATERAL (
        SELECT
            history.effdate,
            history.unitprice,
            history.status
        FROM public.pricehist AS history
        WHERE history.prodcode = detail.prodcode
          AND history.effdate <= sale.salesdate
        ORDER BY history.effdate DESC
        LIMIT 1
    ) AS price ON TRUE
)
SELECT
    transno,
    salesdate,
    sale_status,
    prodcode,
    quantity,
    detail_status,
    price_effective_date,
    resolved_unit_price,
    price_history_status,
    line_amount,
    CASE
        WHEN COUNT(*) FILTER (
                 WHERE detail_status = 'Active'
                   AND (quantity IS NULL OR resolved_unit_price IS NULL)
             )
             OVER (PARTITION BY transno) > 0
        THEN NULL
        ELSE COALESCE(
            SUM(line_amount) FILTER (WHERE detail_status = 'Active')
                OVER (PARTITION BY transno),
            0
        )::NUMERIC(12,2)
    END AS sale_total,
    COUNT(*) FILTER (
        WHERE detail_status = 'Active'
          AND resolved_unit_price IS NULL
    )
        OVER (PARTITION BY transno)::INTEGER AS unresolved_price_line_count,
    COUNT(*) FILTER (
        WHERE detail_status = 'Active'
          AND (quantity IS NULL OR resolved_unit_price IS NULL)
    )
        OVER (PARTITION BY transno)::INTEGER AS unresolved_line_amount_count
FROM priced_lines;

COMMENT ON VIEW public.application_sales_line_amounts IS
'Lowercase application-schema adaptation of the approved price-as-of logic. Includes inactive price history for historical sales, totals only active sale details, and reports unresolved active prices or quantities.';

CREATE VIEW public.sales_transaction_balances
WITH (security_invoker = true)
AS
WITH line_totals AS (
    SELECT
        line.transno,
        MAX(line.unresolved_price_line_count) AS unresolved_price_line_count,
        MAX(line.unresolved_line_amount_count) AS unresolved_line_amount_count,
        MAX(line.sale_total) AS sale_total
    FROM public.application_sales_line_amounts AS line
    GROUP BY line.transno
),
payment_totals AS (
    SELECT
        payment.transno,
        ROUND(
            SUM(payment.amount)
                FILTER (
                    WHERE payment.status = 'Active'
                      AND NOT payment.is_deleted
                ),
            2
        )::NUMERIC(12,2) AS active_payments,
        COUNT(*) FILTER (
            WHERE payment.status = 'Active'
              AND NOT payment.is_deleted
        ) AS active_payment_count,
        COUNT(*) FILTER (
            WHERE payment.status = 'Inactive'
               OR payment.is_deleted
        ) AS inactive_payment_count,
        COUNT(*) FILTER (
            WHERE payment.status = 'Active'
              AND NOT payment.is_deleted
              AND payment.amount IS NULL
        ) AS unresolved_active_payment_count
    FROM public.payment AS payment
    WHERE payment.transno IS NOT NULL
    GROUP BY payment.transno
)
SELECT
    sale.transno,
    sale.salesdate,
    sale.custno,
    sale.status AS sale_status,
    sale.is_deleted,
    CASE
        WHEN COALESCE(line_totals.unresolved_line_amount_count, 0) > 0
        THEN NULL
        ELSE COALESCE(line_totals.sale_total, 0.00)::NUMERIC(12,2)
    END AS sale_total,
    CASE
        WHEN COALESCE(payment_totals.unresolved_active_payment_count, 0) > 0
        THEN NULL
        ELSE COALESCE(payment_totals.active_payments, 0.00)::NUMERIC(12,2)
    END AS total_active_payments,
    CASE
        WHEN COALESCE(line_totals.unresolved_line_amount_count, 0) > 0
          OR COALESCE(payment_totals.unresolved_active_payment_count, 0) > 0
        THEN NULL
        ELSE ROUND(
            COALESCE(line_totals.sale_total, 0.00)
                - COALESCE(payment_totals.active_payments, 0.00),
            2
        )::NUMERIC(12,2)
    END AS outstanding_balance,
    COALESCE(line_totals.unresolved_price_line_count, 0)::INTEGER
        AS unresolved_price_line_count,
    COALESCE(payment_totals.active_payment_count, 0)::INTEGER
        AS active_payment_count,
    COALESCE(payment_totals.inactive_payment_count, 0)::INTEGER
        AS inactive_payment_count,
    COALESCE(payment_totals.unresolved_active_payment_count, 0)::INTEGER
        AS unresolved_active_payment_count
FROM public.sales AS sale
LEFT JOIN line_totals
  ON line_totals.transno = sale.transno
LEFT JOIN payment_totals
  ON payment_totals.transno = sale.transno;

COMMENT ON VIEW public.sales_transaction_balances IS
'Read-only derived totals for lowercase application Sales. Uses active sale details and payments, historical prices effective on the sale date (including inactive history), and preserves unresolved prices and overpayments.';

CREATE VIEW public.customer_sales_balances
WITH (security_invoker = true)
AS
WITH active_customer_sales AS (
    SELECT
        transaction_balance.custno,
        COUNT(*) AS active_sale_count,
        COUNT(*) FILTER (
            WHERE transaction_balance.outstanding_balance IS NULL
        ) AS unresolved_sale_count,
        SUM(transaction_balance.outstanding_balance) AS balance_total
    FROM public.sales_transaction_balances AS transaction_balance
    WHERE transaction_balance.sale_status = 'Active'
      AND NOT transaction_balance.is_deleted
      AND transaction_balance.custno IS NOT NULL
    GROUP BY transaction_balance.custno
)
SELECT
    customer.custno,
    customer.custname,
    customer.status AS customer_status,
    customer.is_deleted,
    COALESCE(active_customer_sales.active_sale_count, 0)::INTEGER
        AS active_sale_count,
    CASE
        WHEN COALESCE(active_customer_sales.unresolved_sale_count, 0) > 0
        THEN NULL
        ELSE COALESCE(active_customer_sales.balance_total, 0.00)::NUMERIC(12,2)
    END AS outstanding_balance,
    COALESCE(active_customer_sales.unresolved_sale_count, 0)::INTEGER
        AS unresolved_sale_count
FROM public.customer AS customer
LEFT JOIN active_customer_sales
  ON active_customer_sales.custno = customer.custno;

COMMENT ON VIEW public.customer_sales_balances IS
'Read-only customer balances summed from linked Active sales only. Sales without a customer are excluded; an unresolved sale keeps the customer total unresolved.';

REVOKE ALL ON TABLE public.sales_transaction_balances,
    public.customer_sales_balances,
    public.application_sales_line_amounts
    FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.sales_transaction_balances,
    public.customer_sales_balances,
    public.application_sales_line_amounts
    TO service_role;
