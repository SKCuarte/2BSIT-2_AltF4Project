CREATE OR REPLACE FUNCTION public.get_product_price_as_of(
    p_product_id VARCHAR,
    p_target_date DATE
)
RETURNS NUMERIC(10,2)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
    SELECT history.unit_price
    FROM public."PRICEHIST" AS history
    WHERE history.product_id = p_product_id
      AND history.effective_date <= p_target_date
    ORDER BY history.effective_date DESC
    LIMIT 1
$$;

COMMENT ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE)
IS 'Returns the latest price effective on or before p_target_date, including inactive price-history rows and regardless of current product status.';

CREATE OR REPLACE VIEW public.sales_line_amounts
WITH (security_invoker = true)
AS
WITH priced_lines AS (
    SELECT
        sale.sale_id,
        sale.sale_date,
        sale.status AS sale_status,
        detail.product_id,
        product.status AS product_status,
        detail.quantity,
        detail.status AS sale_line_status,
        price.effective_date AS price_effective_date,
        price.unit_price AS resolved_unit_price,
        price.status AS price_history_status,
        detail.quantity * price.unit_price AS line_amount
    FROM public."SALES" AS sale
    JOIN public."SALESDETAIL" AS detail
      ON detail.sale_id = sale.sale_id
    JOIN public."PRODUCT" AS product
      ON product.product_id = detail.product_id
    LEFT JOIN LATERAL (
        SELECT
            history.effective_date,
            history.unit_price,
            history.status
        FROM public."PRICEHIST" AS history
        WHERE history.product_id = detail.product_id
          AND history.effective_date <= sale.sale_date
        ORDER BY history.effective_date DESC
        LIMIT 1
    ) AS price ON TRUE
)
SELECT
    sale_id,
    sale_date,
    sale_status,
    product_id,
    product_status,
    quantity,
    sale_line_status,
    price_effective_date,
    resolved_unit_price,
    price_history_status,
    line_amount,
    CASE
        WHEN COUNT(*) FILTER (
                 WHERE sale_line_status = 'Active'
                   AND resolved_unit_price IS NULL
             )
             OVER (PARTITION BY sale_id) > 0
        THEN NULL
        ELSE COALESCE(
            SUM(line_amount) FILTER (WHERE sale_line_status = 'Active')
                OVER (PARTITION BY sale_id),
            0
        )
    END AS sale_total,
    COUNT(*) FILTER (
        WHERE sale_line_status = 'Active'
          AND resolved_unit_price IS NULL
    )
        OVER (PARTITION BY sale_id) AS unresolved_price_line_count
FROM priced_lines;

COMMENT ON VIEW public.sales_line_amounts
IS 'Derived sales lines priced by the latest PRICEHIST row effective on the sale date. Returns all statuses, but sale_total includes only Active sales-detail rows and is NULL when an Active line has no resolved price; unresolved_price_line_count counts only unresolved Active lines.';

REVOKE ALL ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE)
    TO service_role;

REVOKE ALL ON TABLE public.sales_line_amounts
    FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.sales_line_amounts TO service_role;
