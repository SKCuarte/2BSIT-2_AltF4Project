-- CI-only runtime verification for the ephemeral hope_test_development database.
-- All application and audit fixtures are rolled back at the end.
BEGIN;

DO $database_guard$
BEGIN
    IF current_database() <> 'hope_test_development' THEN
        RAISE EXCEPTION
            'Sales lifecycle verification is restricted to hope_test_development';
    END IF;
END;
$database_guard$;

DO $function_privileges$
DECLARE
    sale_function REGPROCEDURE :=
        'public.manage_sales_header(text,text,date,text,text,uuid)'::REGPROCEDURE;
    detail_function REGPROCEDURE :=
        'public.manage_sales_detail(text,text,text,text,numeric,uuid)'::REGPROCEDURE;
    restore_sale_function REGPROCEDURE :=
        'public.restore_sales_header(text,uuid)'::REGPROCEDURE;
    restore_detail_function REGPROCEDURE :=
        'public.restore_sales_detail(text,text,uuid)'::REGPROCEDURE;
BEGIN
    IF NOT has_function_privilege('service_role', sale_function, 'EXECUTE')
       OR NOT has_function_privilege('service_role', detail_function, 'EXECUTE')
       OR NOT has_function_privilege('service_role', restore_sale_function, 'EXECUTE')
       OR NOT has_function_privilege('service_role', restore_detail_function, 'EXECUTE')
       OR has_function_privilege('authenticated', sale_function, 'EXECUTE')
       OR has_function_privilege('authenticated', detail_function, 'EXECUTE')
       OR has_function_privilege('authenticated', restore_sale_function, 'EXECUTE')
       OR has_function_privilege('authenticated', restore_detail_function, 'EXECUTE')
       OR has_function_privilege('anon', sale_function, 'EXECUTE')
       OR has_function_privilege('anon', detail_function, 'EXECUTE')
       OR has_function_privilege('anon', restore_sale_function, 'EXECUTE')
       OR has_function_privilege('anon', restore_detail_function, 'EXECUTE') THEN
        RAISE EXCEPTION
            'Sales lifecycle RPCs must be executable only by service_role';
    END IF;
END;
$function_privileges$;

DO $auth_fixture_guard$
DECLARE
    fixture_count INTEGER;
BEGIN
    SELECT COUNT(*)
    INTO fixture_count
    FROM (VALUES
        ('00000000-0000-4000-8000-000000000021', 'emp.user@ci.invalid'),
        ('00000000-0000-4000-8000-000000000022', 'emp.noright@ci.invalid'),
        ('00000000-0000-4000-8000-000000000023', 'emp.admin@ci.invalid'),
        ('00000000-0000-4000-8000-000000000024', 'emp.super@ci.invalid')
    ) AS fixture(auth_user_id, email)
    JOIN auth.users AS existing_user
      ON existing_user.id = fixture.auth_user_id::UUID
     AND lower(existing_user.email) = lower(fixture.email);

    IF fixture_count <> 4 THEN
        RAISE EXCEPTION
            'Expected 4 pre-seeded Sales Auth fixtures, found %',
            fixture_count;
    END IF;
END;
$auth_fixture_guard$;

INSERT INTO public.app_user (
    first_name,
    last_name,
    email,
    role_id,
    auth_user_id,
    approval_status,
    status,
    is_blocked,
    email_verified_at
)
SELECT fixture.first_name,
       fixture.last_name,
       fixture.email,
       account_role.id,
       fixture.auth_user_id::UUID,
       'Approved',
       'Active',
       FALSE,
       auth_user.email_confirmed_at
FROM (VALUES
    ('Sales', 'User', 'emp.user@ci.invalid', 'User', '00000000-0000-4000-8000-000000000021'),
    ('Sales', 'NoRight', 'emp.noright@ci.invalid', 'User', '00000000-0000-4000-8000-000000000022'),
    ('Sales', 'Admin', 'emp.admin@ci.invalid', 'Admin', '00000000-0000-4000-8000-000000000023'),
    ('Sales', 'Superadmin', 'emp.super@ci.invalid', 'Superadmin', '00000000-0000-4000-8000-000000000024')
) AS fixture(first_name, last_name, email, role_name, auth_user_id)
JOIN public.role AS account_role
  ON account_role.name = fixture.role_name
 AND account_role.status = 'Active'
JOIN auth.users AS auth_user
  ON auth_user.id = fixture.auth_user_id::UUID
 AND lower(auth_user.email) = lower(fixture.email);

SELECT set_config(
    'app.user_id',
    (SELECT id::TEXT
     FROM public.app_user
     WHERE email = 'emp.super@ci.invalid'),
    TRUE
);
INSERT INTO public.user_permission (user_id, right_id, granted_by)
SELECT target.id, permission.id, grantor.id
FROM public.app_user AS target
JOIN public.rights AS permission
  ON permission.code IN (
      'SALES_DELETE',
      'SALESDETAIL_ADD',
      'SALESDETAIL_EDIT',
      'SALESDETAIL_DELETE'
  )
 AND permission.status = 'Active'
JOIN public.module AS module
  ON module.id = permission.module_id
 AND module.code = 'SALES'
 AND module.status = 'Active'
JOIN public.app_user AS grantor
  ON grantor.email = 'emp.super@ci.invalid'
WHERE target.email = 'emp.user@ci.invalid';

DO $fixture_guard$
BEGIN
    IF EXISTS (SELECT 1 FROM public.customer WHERE custno = 'C981')
       OR EXISTS (SELECT 1 FROM public.employee WHERE empno = 'E981')
       OR EXISTS (SELECT 1 FROM public.product WHERE prodcode = 'P981')
       OR EXISTS (SELECT 1 FROM public.product WHERE prodcode = 'P982')
       OR EXISTS (SELECT 1 FROM public.sales WHERE transno = 'TR998801')
       OR EXISTS (SELECT 1 FROM public.payment WHERE orno = 'OR998801') THEN
        RAISE EXCEPTION 'Sales lifecycle verification fixture IDs are already in use';
    END IF;
END;
$fixture_guard$;

SELECT set_config('app.username', 'sales.lifecycle.verification', TRUE);
INSERT INTO public.customer (custno, custname)
VALUES ('C981', 'Lifecycle Verify');
INSERT INTO public.employee (empno, firstname, lastname)
VALUES ('E981', 'Sales', 'Lifecycle');
INSERT INTO public.product (prodcode, description, unit)
VALUES ('P981', 'Lifecycle Verify', 'ea'),
       ('P982', 'Lifecycle Add Verify', 'ea');
INSERT INTO public.pricehist (effdate, prodcode, unitprice)
VALUES (DATE '2025-01-01', 'P981', 10.00),
       (DATE '2025-01-01', 'P982', 20.00);
INSERT INTO public.sales (
    transno, salesdate, custno, empno, status, is_deleted
)
VALUES (
    'TR998801', DATE '2025-01-02', 'C981', 'E981', 'Active', FALSE
);
INSERT INTO public.salesdetail (
    transno, prodcode, quantity, is_deleted
)
VALUES ('TR998801', 'P981', 1.00, FALSE);
INSERT INTO public.payment (
    orno, paydate, amount, transno, status, is_deleted
)
VALUES ('OR998801', DATE '2025-01-02', 5.00, 'TR998801', 'Active', FALSE);

SET LOCAL ROLE service_role;

DO $sales_authorization_and_deactivation$
DECLARE
    denied BOOLEAN;
    blocked BOOLEAN;
    created_sale JSONB;
BEGIN
    denied := FALSE;
    BEGIN
        PERFORM public.create_sales_header(
            DATE '2025-01-02', 'C981', 'E981',
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALES_ADD created a Sale';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_sales_header(
            'EDIT', 'TR998801', DATE '2025-01-02', 'C981', 'E981',
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALES_EDIT edited a Sale';
    END IF;

    SELECT public.create_sales_header(
        DATE '2025-01-02', 'C981', 'E981',
        UUID '00000000-0000-4000-8000-000000000023'
    )
    INTO created_sale;
    IF created_sale ->> 'stamp' NOT LIKE 'ADD emp.admin@ci.invalid %'
       OR created_sale ->> 'is_deleted' <> 'false' THEN
        RAISE EXCEPTION 'Authorized Sales ADD did not create an audited active Sale';
    END IF;

    IF NOT public.manage_sales_header(
        'EDIT', 'TR998801', DATE '2025-01-03', 'C981', 'E981',
        UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'An Admin could not edit a Sale';
    END IF;
    denied := FALSE;
    BEGIN
        PERFORM public.manage_sales_header(
            'DELETE', 'TR998801', NULL, NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALES_DELETE deactivated a Sale';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'ADD', 'TR998801', NULL, 'P982', 1.00,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALESDETAIL_ADD added a Sale Detail';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'EDIT', 'TR998801', 'P981', 'P981', 2.00,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALESDETAIL_EDIT edited a Sale Detail';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'DELETE', 'TR998801', 'P981', NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000022'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User without SALESDETAIL_DELETE deactivated a Sale Detail';
    END IF;

    IF NOT public.manage_sales_header(
        'DELETE', 'TR998801', NULL, NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'A User with SALES_DELETE could not deactivate a Sale with children';
    END IF;

    blocked := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'ADD', 'TR998801', NULL, 'P982', 1.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN SQLSTATE '55000' THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Sale Detail add was allowed under an inactive Sale';
    END IF;

    blocked := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'EDIT', 'TR998801', 'P981', 'P981', 2.00,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN SQLSTATE '55000' THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Sale Detail edit was allowed under an inactive Sale';
    END IF;

    blocked := FALSE;
    BEGIN
        PERFORM public.manage_sales_detail(
            'DELETE', 'TR998801', 'P981', NULL, NULL,
            UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN SQLSTATE '55000' THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Sale Detail deactivate was allowed under an inactive Sale';
    END IF;

    denied := FALSE;
    BEGIN
        PERFORM public.restore_sales_header(
            'TR998801', UUID '00000000-0000-4000-8000-000000000021'
        );
    EXCEPTION
        WHEN insufficient_privilege THEN
            denied := TRUE;
    END;
    IF NOT denied THEN
        RAISE EXCEPTION 'A User unexpectedly restored a Sale';
    END IF;
END;
$sales_authorization_and_deactivation$;

RESET ROLE;

DO $inactive_sale_assertions$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'TR998801'
          AND status = 'Inactive'
          AND is_deleted
          AND stamp LIKE 'DELETE emp.user@ci.invalid %'
    ) THEN
        RAISE EXCEPTION
            'Sale deactivation must synchronize status and record the actor and time';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.salesdetail
        WHERE transno = 'TR998801'
          AND prodcode = 'P981'
          AND NOT is_deleted
          AND stamp LIKE 'ADD sales.lifecycle.verification %'
    ) THEN
        RAISE EXCEPTION 'Sale deactivation changed or removed its Sale Detail';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno = 'OR998801'
          AND status = 'Active'
          AND NOT is_deleted
          AND stamp LIKE 'ADD sales.lifecycle.verification %'
    ) THEN
        RAISE EXCEPTION 'Sale deactivation changed or removed its Payment';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'sales'
          AND action = 'DELETE'
          AND record_key = 'TR998801'
          AND action_by = 'emp.user@ci.invalid'
          AND action_at IS NOT NULL
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'sales'
          AND action = 'EDIT'
          AND record_key = 'TR998801'
          AND action_by = 'emp.admin@ci.invalid'
          AND action_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Sales header actions were not recorded in the audit log';
    END IF;
END;
$inactive_sale_assertions$;

SET LOCAL ROLE service_role;

DO $sale_restore$
BEGIN
    IF NOT public.restore_sales_header(
        'TR998801', UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'An Admin could not restore a Sale with children';
    END IF;
END;
$sale_restore$;

RESET ROLE;

DO $restored_sale_assertions$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'TR998801'
          AND salesdate = DATE '2025-01-03'
          AND status = 'Active'
          AND NOT is_deleted
          AND stamp LIKE 'RESTORE emp.admin@ci.invalid %'
    ) THEN
        RAISE EXCEPTION
            'Sale restore must synchronize status and record the actor and time';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.salesdetail
        WHERE transno = 'TR998801'
          AND prodcode = 'P981'
          AND NOT is_deleted
          AND stamp LIKE 'ADD sales.lifecycle.verification %'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno = 'OR998801'
          AND status = 'Active'
          AND NOT is_deleted
          AND stamp LIKE 'ADD sales.lifecycle.verification %'
    ) THEN
        RAISE EXCEPTION 'Sale restore changed its Sale Details or Payments';
    END IF;
END;
$restored_sale_assertions$;

SET LOCAL ROLE service_role;

DO $sale_detail_mutations$
BEGIN
    IF NOT public.manage_sales_detail(
        'ADD', 'TR998801', NULL, 'P982', 1.00,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'A User with SALESDETAIL_ADD could not add a Sale Detail';
    END IF;

    IF NOT public.manage_sales_detail(
        'EDIT', 'TR998801', 'P981', 'P981', 2.00,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'Sale Detail could not be edited after restoring its Sale';
    END IF;

    IF NOT public.manage_sales_detail(
        'DELETE', 'TR998801', 'P981', NULL, NULL,
        UUID '00000000-0000-4000-8000-000000000021'
    ) THEN
        RAISE EXCEPTION 'A User with SALESDETAIL_DELETE could not deactivate a Sale Detail';
    END IF;

    IF NOT public.restore_sales_detail(
        'TR998801', 'P981', UUID '00000000-0000-4000-8000-000000000023'
    ) THEN
        RAISE EXCEPTION 'An Admin could not restore a Sale Detail';
    END IF;
END;
$sale_detail_mutations$;

RESET ROLE;

DO $final_sales_assertions$
DECLARE
    blocked BOOLEAN;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.sales
        WHERE transno = 'TR998801'
          AND status = 'Active'
          AND NOT is_deleted
          AND stamp LIKE 'RESTORE emp.admin@ci.invalid %'
    ) THEN
        RAISE EXCEPTION 'Sale restore did not leave the Sale Active and stamped';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.salesdetail
        WHERE transno = 'TR998801'
          AND prodcode = 'P981'
          AND quantity = 2.00
          AND NOT is_deleted
          AND stamp LIKE 'RESTORE emp.admin@ci.invalid %'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.salesdetail
        WHERE transno = 'TR998801'
          AND prodcode = 'P982'
          AND NOT is_deleted
          AND stamp LIKE 'ADD emp.user@ci.invalid %'
    ) THEN
        RAISE EXCEPTION 'Sale Detail actions did not preserve the expected records and stamps';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.payment
        WHERE orno = 'OR998801'
          AND status = 'Active'
          AND NOT is_deleted
          AND stamp LIKE 'ADD sales.lifecycle.verification %'
    ) THEN
        RAISE EXCEPTION 'Sale lifecycle actions changed the linked Payment';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'sales'
          AND action = 'DELETE'
          AND record_key = 'TR998801'
          AND action_by = 'emp.user@ci.invalid'
          AND action_at IS NOT NULL
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'sales'
          AND action = 'RESTORE'
          AND record_key = 'TR998801'
          AND action_by = 'emp.admin@ci.invalid'
          AND action_at IS NOT NULL
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'salesdetail'
          AND action = 'DELETE'
          AND record_key = 'TR998801|P981'
          AND action_by = 'emp.user@ci.invalid'
          AND action_at IS NOT NULL
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.audit_log
        WHERE table_name = 'salesdetail'
          AND action = 'RESTORE'
          AND record_key = 'TR998801|P981'
          AND action_by = 'emp.admin@ci.invalid'
          AND action_at IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'Sales lifecycle transitions were not recorded in the audit log';
    END IF;

    blocked := FALSE;
    BEGIN
        DELETE FROM public.salesdetail
        WHERE transno = 'TR998801'
          AND prodcode = 'P981';
    EXCEPTION
        WHEN raise_exception THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Physical deletion of a Sale Detail was not blocked';
    END IF;

    blocked := FALSE;
    BEGIN
        DELETE FROM public.payment
        WHERE orno = 'OR998801';
    EXCEPTION
        WHEN raise_exception THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Physical deletion of a Payment was not blocked';
    END IF;

    blocked := FALSE;
    BEGIN
        DELETE FROM public.sales
        WHERE transno = 'TR998801';
    EXCEPTION
        WHEN raise_exception THEN
            blocked := TRUE;
    END;
    IF NOT blocked THEN
        RAISE EXCEPTION 'Physical deletion of a Sale was not blocked';
    END IF;
END;
$final_sales_assertions$;

ROLLBACK;
