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
    SELECT ph.unit_price
    FROM public."PRICEHIST" ph
    JOIN public."PRODUCT" product
      ON product.product_id = ph.product_id
    WHERE ph.product_id = p_product_id
      AND product.status = 'Active'
      AND ph.effective_date <= p_target_date
    ORDER BY ph.effective_date DESC
    LIMIT 1
$$;

COMMENT ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE)
IS 'Returns the latest price effective on or before p_target_date for an active product. PRICEHIST status is not filtered; inactive rows are treated as historical.';

COMMENT ON COLUMN public."PRICEHIST".status
IS 'Active rows are current; inactive rows are historical and remain eligible for as-of price queries.';

CREATE INDEX IF NOT EXISTS idx_pricehist_product_effective
    ON public."PRICEHIST"(product_id, effective_date DESC);

REVOKE ALL ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_price_as_of(VARCHAR, DATE)
    TO authenticated, service_role;

REVOKE ALL ON TABLE public."PRICEHIST" FROM PUBLIC, anon, authenticated;
