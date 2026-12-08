CREATE OR REPLACE VIEW public.sale_payment_balances
WITH (security_invoker = true)
AS
WITH line_totals AS (
    SELECT
        line.sale_id,
        MAX(line.sale_total) AS sale_total,
        MAX(line.unresolved_price_line_count) AS unresolved_price_line_count
    FROM public.sales_line_amounts AS line
    GROUP BY line.sale_id
),
payment_totals AS (
    SELECT
        payment.sale_id,
        ROUND(
            SUM(payment.payment_amount)
                FILTER (WHERE payment.status = 'Active'),
            2
        )::NUMERIC(12,2) AS active_payments,
        COUNT(*) FILTER (WHERE payment.status = 'Active') AS active_payment_count,
        COUNT(*) FILTER (WHERE payment.status = 'Inactive') AS inactive_payment_count,
        COUNT(*) FILTER (
            WHERE payment.status = 'Active'
              AND payment.payment_amount IS NULL
        ) AS unresolved_active_payment_count,
        JSONB_AGG(
            JSONB_BUILD_OBJECT(
                'payment_id', payment.payment_id,
                'payment_date', payment.payment_date,
                'payment_amount', payment.payment_amount,
                'status', payment.status
            )
            ORDER BY payment.payment_date, payment.payment_id
        ) AS linked_payments
    FROM public."PAYMENT" AS payment
    WHERE payment.sale_id IS NOT NULL
    GROUP BY payment.sale_id
)
SELECT
    sale.sale_id,
    sale.sale_date,
    sale.status AS sale_status,
    CASE
        WHEN line_totals.sale_id IS NULL THEN 0.00::NUMERIC(12,2)
        ELSE ROUND(line_totals.sale_total, 2)::NUMERIC(12,2)
    END AS sale_total,
    CASE
        WHEN COALESCE(payment_totals.unresolved_active_payment_count, 0) > 0
        THEN NULL
        ELSE COALESCE(payment_totals.active_payments, 0.00)::NUMERIC(12,2)
    END AS active_payments,
    CASE
        WHEN (line_totals.sale_id IS NOT NULL AND line_totals.sale_total IS NULL)
          OR COALESCE(payment_totals.unresolved_active_payment_count, 0) > 0
        THEN NULL
        ELSE ROUND(
            COALESCE(line_totals.sale_total, 0.00)
                - COALESCE(payment_totals.active_payments, 0.00),
            2
        )::NUMERIC(12,2)
    END AS balance,
    COALESCE(line_totals.unresolved_price_line_count, 0)::INTEGER
        AS unresolved_price_line_count,
    COALESCE(payment_totals.active_payment_count, 0)::INTEGER
        AS active_payment_count,
    COALESCE(payment_totals.inactive_payment_count, 0)::INTEGER
        AS inactive_payment_count,
    COALESCE(payment_totals.unresolved_active_payment_count, 0)::INTEGER
        AS unresolved_active_payment_count,
    COALESCE(payment_totals.linked_payments, '[]'::JSONB) AS linked_payments
FROM public."SALES" AS sale
LEFT JOIN line_totals
  ON line_totals.sale_id = sale.sale_id
LEFT JOIN payment_totals
  ON payment_totals.sale_id = sale.sale_id;

COMMENT ON VIEW public.sale_payment_balances IS
'Derived sale totals, active linked payments, and balances. Includes every sale and all linked payment statuses; unresolved sale prices or NULL active payment amounts produce a NULL balance. Unlinked payments are not included; query public."PAYMENT" WHERE sale_id IS NULL to find them.';

REVOKE ALL ON TABLE public.sale_payment_balances
    FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.sale_payment_balances TO service_role;
