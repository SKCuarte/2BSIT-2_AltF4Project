BEGIN;

INSERT INTO public."PRICEHIST" (product_id, effective_date, unit_price, status, stamp)
VALUES
    ('P-003', '2026-10-01', 30.00, 'Inactive', 'VERIFICATION historical 2026-10-01'),
    ('P-003', '2026-11-01', 32.00, 'Active', 'VERIFICATION current 2026-11-01'),
    ('P-004', '2026-10-15', 9.75, 'Active', 'VERIFICATION inactive product')
ON CONFLICT (product_id, effective_date) DO UPDATE
SET unit_price = EXCLUDED.unit_price,
    status = EXCLUDED.status,
    stamp = EXCLUDED.stamp;

DO $$
DECLARE resolved_price NUMERIC(10,2);
BEGIN
    resolved_price := public.get_product_price_as_of('P-003', '2026-01-31');
    IF resolved_price IS NOT NULL THEN
        RAISE EXCEPTION 'P-003 before its first price: expected NULL, got %', resolved_price;
    END IF;

    resolved_price := public.get_product_price_as_of('P-003', '2026-09-30');
    IF resolved_price IS DISTINCT FROM 28.00::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'P-003 before later history: expected 28.00, got %', resolved_price;
    END IF;

    resolved_price := public.get_product_price_as_of('P-003', '2026-10-15');
    IF resolved_price IS DISTINCT FROM 30.00::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'Inactive historical P-003 row was not applied: expected 30.00, got %', resolved_price;
    END IF;

    resolved_price := public.get_product_price_as_of('P-003', '2026-11-01');
    IF resolved_price IS DISTINCT FROM 32.00::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'P-003 latest active row: expected 32.00, got %', resolved_price;
    END IF;

    resolved_price := public.get_product_price_as_of('P-004', '2026-12-31');
    IF resolved_price IS DISTINCT FROM 9.75::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'Inactive P-004 historical price should remain resolvable: got %', resolved_price;
    END IF;

    resolved_price := public.get_product_price_as_of('UNKNOWN', '2026-12-31');
    IF resolved_price IS NOT NULL THEN
        RAISE EXCEPTION 'Unknown product: expected NULL, got %', resolved_price;
    END IF;
END;
$$;

SET ROLE anon;
DO $$
DECLARE denied BOOLEAN := FALSE;
BEGIN
    BEGIN
        PERFORM public.get_product_price_as_of('P-003', '2026-11-01');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'anon unexpectedly executed get_product_price_as_of';
    END IF;
END;
$$;
RESET ROLE;

SET ROLE authenticated;
DO $$
DECLARE denied BOOLEAN := FALSE;
BEGIN
    BEGIN
        PERFORM public.get_product_price_as_of('P-004', '2026-12-31');
    EXCEPTION WHEN insufficient_privilege THEN
        denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'authenticated unexpectedly read inactive product price history';
    END IF;
END;
$$;
RESET ROLE;

SET ROLE service_role;
DO $$
DECLARE resolved_price NUMERIC(10,2);
BEGIN
    resolved_price := public.get_product_price_as_of('P-004', '2026-12-31');
    IF resolved_price IS DISTINCT FROM 9.75::NUMERIC(10,2) THEN
        RAISE EXCEPTION 'service_role failed to resolve inactive product price history: %',
            resolved_price;
    END IF;
END;
$$;
RESET ROLE;

DO $$
BEGIN
    IF NOT has_function_privilege(
           'service_role',
           'public.get_product_price_as_of(character varying,date)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'anon',
           'public.get_product_price_as_of(character varying,date)',
           'EXECUTE'
       )
       OR has_function_privilege(
           'authenticated',
           'public.get_product_price_as_of(character varying,date)',
           'EXECUTE'
       )
       OR has_table_privilege('anon', 'public."PRICEHIST"', 'SELECT')
       OR has_table_privilege('authenticated', 'public."PRICEHIST"', 'SELECT') THEN
        RAISE EXCEPTION 'client roles must not execute the price function or read PRICEHIST directly';
    END IF;
END;
$$;

ROLLBACK;
