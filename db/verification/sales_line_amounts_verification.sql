BEGIN;

INSERT INTO public."PRODUCT" (product_id, product_name, unit, status, stamp)
VALUES
    ('Q14001', 'Price history fixture', 'pc', 'Inactive', 'CREATED db_verification'),
    ('Q14002', 'Priced line fixture', 'pc', 'Active', 'CREATED db_verification'),
    ('Q14003', 'Missing price fixture', 'pc', 'Active', 'CREATED db_verification');

INSERT INTO public."PRICEHIST" (
    product_id, effective_date, unit_price, status, stamp
)
VALUES
    ('Q14001', '2020-01-01', 10.00, 'Active', 'CREATED db_verification'),
    ('Q14001', '2025-01-01', 12.00, 'Inactive', 'EDITED db_verification'),
    ('Q14001', '2026-01-01', 99.00, 'Active', 'EDITED db_verification'),
    ('Q14002', '2025-01-01', 5.00, 'Active', 'CREATED db_verification'),
    ('Q14003', '2026-01-01', 7.00, 'Active', 'CREATED db_verification');

INSERT INTO public."SALES" (sale_id, sale_date, status, stamp)
VALUES
    ('Q140001', '2025-06-15', 'Inactive', 'CREATED db_verification'),
    ('Q140002', '2025-06-15', 'Active', 'CREATED db_verification'),
    ('Q140003', '2025-06-15', 'Active', 'CREATED db_verification');

INSERT INTO public."SALESDETAIL" (
    sale_id, product_id, quantity, status, stamp
)
VALUES
    ('Q140001', 'Q14001', 2.00, 'Inactive', 'CREATED db_verification'),
    ('Q140001', 'Q14002', 3.00, 'Active', 'CREATED db_verification'),
    ('Q140001', 'Q14003', 1.00, 'Inactive', 'CREATED db_verification'),
    ('Q140002', 'Q14002', 1.00, 'Active', 'CREATED db_verification'),
    ('Q140002', 'Q14003', 4.00, 'Active', 'CREATED db_verification'),
    ('Q140003', 'Q14001', 1.00, 'Inactive', 'CREATED db_verification');

DO $$
DECLARE
    historical_line RECORD;
    inactive_missing_line RECORD;
    inactive_only_line RECORD;
    priced_line RECORD;
    missing_line RECORD;
BEGIN
    IF public.get_product_price_as_of('Q14001', DATE '2025-06-15')
       IS DISTINCT FROM 12.00::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'As-of helper did not resolve inactive product/history price';
    END IF;

    IF (SELECT COUNT(*) FROM public.sales_line_amounts
        WHERE sale_id = 'Q140001') <> 3 THEN
        RAISE EXCEPTION 'Expected all three lines for multi-line sale Q140001';
    END IF;

    SELECT * INTO historical_line
    FROM public.sales_line_amounts
    WHERE sale_id = 'Q140001'
      AND product_id = 'Q14001';

    IF historical_line.sale_date <> DATE '2025-06-15'
       OR historical_line.sale_status <> 'Inactive'
       OR historical_line.sale_line_status <> 'Inactive'
       OR historical_line.product_status <> 'Inactive'
       OR historical_line.price_effective_date <> DATE '2025-01-01'
       OR historical_line.price_history_status <> 'Inactive'
       OR historical_line.resolved_unit_price <> 12.00
       OR historical_line.line_amount <> 24.00
       OR historical_line.sale_total <> 15.00
       OR historical_line.unresolved_price_line_count <> 0 THEN
        RAISE EXCEPTION 'Historical/inactive price or status calculation was incorrect: %',
            row_to_json(historical_line);
    END IF;

    SELECT * INTO inactive_missing_line
    FROM public.sales_line_amounts
    WHERE sale_id = 'Q140001'
      AND product_id = 'Q14003';

    IF inactive_missing_line.sale_line_status <> 'Inactive'
       OR inactive_missing_line.resolved_unit_price IS NOT NULL
       OR inactive_missing_line.line_amount IS NOT NULL
       OR inactive_missing_line.unresolved_price_line_count <> 0
       OR inactive_missing_line.sale_total <> 15.00 THEN
        RAISE EXCEPTION 'Inactive missing-price line affected the Active-only sale total: %',
            row_to_json(inactive_missing_line);
    END IF;

    SELECT * INTO inactive_only_line
    FROM public.sales_line_amounts
    WHERE sale_id = 'Q140003';

    IF inactive_only_line.sale_line_status <> 'Inactive'
       OR inactive_only_line.sale_total <> 0 THEN
        RAISE EXCEPTION 'Sale with no Active lines should have a zero total: %',
            row_to_json(inactive_only_line);
    END IF;

    SELECT * INTO priced_line
    FROM public.sales_line_amounts
    WHERE sale_id = 'Q140002'
      AND product_id = 'Q14002';

    IF priced_line.resolved_unit_price <> 5.00
       OR priced_line.line_amount <> 5.00
       OR priced_line.sale_total IS NOT NULL
       OR priced_line.unresolved_price_line_count <> 1 THEN
        RAISE EXCEPTION 'Sale total must remain unresolved when another line has no price: %',
            row_to_json(priced_line);
    END IF;

    SELECT * INTO missing_line
    FROM public.sales_line_amounts
    WHERE sale_id = 'Q140002'
      AND product_id = 'Q14003';

    IF missing_line.price_effective_date IS NOT NULL
       OR missing_line.resolved_unit_price IS NOT NULL
       OR missing_line.price_history_status IS NOT NULL
       OR missing_line.line_amount IS NOT NULL
       OR missing_line.sale_total IS NOT NULL
       OR missing_line.unresolved_price_line_count <> 1 THEN
        RAISE EXCEPTION 'Missing applicable price was hidden or treated as zero: %',
            row_to_json(missing_line);
    END IF;
END;
$$;

ROLLBACK;
