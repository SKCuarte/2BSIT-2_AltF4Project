BEGIN;

DO $payment_status_verification$
DECLARE
    payment_status TEXT;
    payment_deleted BOOLEAN;
    invalid_status_rejected BOOLEAN := FALSE;
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno = 'OR999998'
    ) THEN
        RAISE EXCEPTION 'Payment status verification fixture OR999998 already exists';
    END IF;

    INSERT INTO public.payment (orno, paydate, amount, transno)
    VALUES ('OR999998', DATE '2025-06-16', 1.00, NULL);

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
END;
$payment_status_verification$;

ROLLBACK;
