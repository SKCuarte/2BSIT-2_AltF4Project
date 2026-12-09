BEGIN;

DO $payment_status_verification$
DECLARE
    payment_status TEXT;
    payment_deleted BOOLEAN;
    sales_status TEXT;
    sales_deleted BOOLEAN;
    invalid_status_rejected BOOLEAN := FALSE;
    invalid_sales_status_rejected BOOLEAN := FALSE;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'TR999998'
    ) THEN
        RAISE EXCEPTION 'Sales status verification fixture TR999998 already exists';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno = 'OR999998'
    ) THEN
        RAISE EXCEPTION 'Payment status verification fixture OR999998 already exists';
    END IF;

    INSERT INTO public.sales (transno, salesdate)
    VALUES ('TR999998', DATE '2025-06-15');

    SELECT status, is_deleted
    INTO sales_status, sales_deleted
    FROM public.sales
    WHERE transno = 'TR999998';

    IF sales_status <> 'Active' OR sales_deleted THEN
        RAISE EXCEPTION
            'New sales must default to Active and not deleted; got status %, is_deleted %',
            sales_status, sales_deleted;
    END IF;

    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES ('OR999998', DATE '2025-06-16', 1.00, 'TR999998');

    SELECT status, is_deleted
    INTO payment_status, payment_deleted
    FROM public.payment
    WHERE orno = 'OR999998';

    IF payment_status <> 'Active' OR payment_deleted THEN
        RAISE EXCEPTION
            'New payments must default to Active and not deleted; got status %, is_deleted %',
            payment_status, payment_deleted;
    END IF;

    UPDATE public.payment
    SET is_deleted = TRUE
    WHERE orno = 'OR999998';

    SELECT status, is_deleted
    INTO payment_status, payment_deleted
    FROM public.payment
    WHERE orno = 'OR999998';

    IF payment_status <> 'Inactive' OR NOT payment_deleted THEN
        RAISE EXCEPTION
            'Soft-deleting a payment must set Inactive; got status %, is_deleted %',
            payment_status, payment_deleted;
    END IF;

    UPDATE public.payment
    SET status = 'Active'
    WHERE orno = 'OR999998';

    SELECT status, is_deleted
    INTO payment_status, payment_deleted
    FROM public.payment
    WHERE orno = 'OR999998';

    IF payment_status <> 'Active' OR payment_deleted THEN
        RAISE EXCEPTION
            'Restoring a payment must clear is_deleted; got status %, is_deleted %',
            payment_status, payment_deleted;
    END IF;

    BEGIN
        UPDATE public.payment
        SET status = 'Unknown'
        WHERE orno = 'OR999998';
    EXCEPTION
        WHEN check_violation THEN
            invalid_status_rejected := TRUE;
    END;

    IF NOT invalid_status_rejected THEN
        RAISE EXCEPTION 'Payment status constraint accepted an invalid status';
    END IF;

    UPDATE public.payment
    SET is_deleted = TRUE
    WHERE orno = 'OR999998';

    UPDATE public.sales
    SET is_deleted = TRUE
    WHERE transno = 'TR999998';

    SELECT status, is_deleted
    INTO sales_status, sales_deleted
    FROM public.sales
    WHERE transno = 'TR999998';

    IF sales_status <> 'Inactive' OR NOT sales_deleted THEN
        RAISE EXCEPTION
            'Soft-deleting a sale must set Inactive; got status %, is_deleted %',
            sales_status, sales_deleted;
    END IF;

    UPDATE public.sales
    SET status = 'Active'
    WHERE transno = 'TR999998';

    SELECT status, is_deleted
    INTO sales_status, sales_deleted
    FROM public.sales
    WHERE transno = 'TR999998';

    IF sales_status <> 'Active' OR sales_deleted THEN
        RAISE EXCEPTION
            'Restoring a sale must clear is_deleted; got status %, is_deleted %',
            sales_status, sales_deleted;
    END IF;

    BEGIN
        UPDATE public.sales
        SET status = 'Unknown'
        WHERE transno = 'TR999998';
    EXCEPTION
        WHEN check_violation THEN
            invalid_sales_status_rejected := TRUE;
    END;

    IF NOT invalid_sales_status_rejected THEN
        RAISE EXCEPTION 'Sales status constraint accepted an invalid status';
    END IF;
END;
$payment_status_verification$;

ROLLBACK;
