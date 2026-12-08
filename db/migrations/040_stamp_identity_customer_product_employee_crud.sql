DO $preflight$
DECLARE
    expected_column RECORD;
    expected_right RECORD;
    target_table TEXT;
BEGIN
    IF pg_catalog.to_regclass('public.customer') IS NULL
        OR pg_catalog.to_regclass('public.product') IS NULL
        OR pg_catalog.to_regclass('public.employee') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL THEN
        RAISE EXCEPTION
            'Actor-aware CRUD requires the verified application, authorization, and audit tables';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('customer', 'custno'),
            ('customer', 'custname'),
            ('customer', 'address'),
            ('customer', 'payterm'),
            ('customer', 'status'),
            ('customer', 'is_deleted'),
            ('customer', 'stamp'),
            ('product', 'prodcode'),
            ('product', 'description'),
            ('product', 'unit'),
            ('product', 'is_deleted'),
            ('product', 'stamp'),
            ('employee', 'empno'),
            ('employee', 'firstname'),
            ('employee', 'lastname'),
            ('employee', 'gender'),
            ('employee', 'birthdate'),
            ('employee', 'hiredate'),
            ('employee', 'sepdate'),
            ('employee', 'status'),
            ('employee', 'is_deleted'),
            ('employee', 'stamp'),
            ('app_user', 'auth_user_id'),
            ('app_user', 'email'),
            ('app_user', 'role_id'),
            ('app_user', 'status'),
            ('app_user', 'approval_status'),
            ('app_user', 'is_blocked'),
            ('role', 'id'),
            ('role', 'name'),
            ('role', 'status'),
            ('module', 'id'),
            ('module', 'code'),
            ('module', 'status'),
            ('rights', 'id'),
            ('rights', 'module_id'),
            ('rights', 'code'),
            ('rights', 'status'),
            ('user_permission', 'user_id'),
            ('user_permission', 'right_id'),
            ('user_permission', 'status')
        ) AS required_columns(table_name, column_name)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || expected_column.table_name)
              AND attribute.attname = expected_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
        ) THEN
            RAISE EXCEPTION
                'Actor-aware CRUD requires column public.%.%',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL THEN
        RAISE EXCEPTION
            'Actor-aware CRUD requires the existing Stamp, audit, and child-protection trigger functions';
    END IF;

    FOREACH target_table IN ARRAY ARRAY['customer', 'product', 'employee']
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid =
                pg_catalog.to_regclass('public.' || target_table)
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_set_stamp()')
        ) OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid =
                pg_catalog.to_regclass('public.' || target_table)
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure('public.trg_audit_log()')
        ) THEN
            RAISE EXCEPTION
            'Actor-aware CRUD requires the existing Stamp and audit triggers on public.%',
                target_table;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS trigger_info
        WHERE trigger_info.tgrelid = 'public.customer'::regclass
          AND NOT trigger_info.tgisinternal
          AND trigger_info.tgenabled IN ('O', 'A')
          AND trigger_info.tgfoid =
              pg_catalog.to_regprocedure('public.trg_check_children()')
    ) THEN
        RAISE EXCEPTION
            'Actor-aware Customer CRUD requires its existing related-record protection trigger';
    END IF;

    FOR expected_right IN
        SELECT *
        FROM (VALUES
            ('CUSTOMER_ADD', 'CUSTOMER'),
            ('CUSTOMER_EDIT', 'CUSTOMER'),
            ('CUSTOMER_DELETE', 'CUSTOMER'),
            ('PRODUCT_ADD', 'PRODUCT'),
            ('PRODUCT_EDIT', 'PRODUCT'),
            ('EMPLOYEE_ADD', 'HR'),
            ('EMPLOYEE_EDIT', 'HR')
        ) AS required_rights(right_code, module_code)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM public.module AS module
            JOIN public.rights AS permission
              ON permission.module_id = module.id
             AND permission.code = expected_right.right_code
             AND permission.status = 'Active'
            WHERE module.code = expected_right.module_code
              AND module.status = 'Active'
        ) THEN
            RAISE EXCEPTION
                'Actor-aware CRUD requires active right % in module %',
                expected_right.right_code, expected_right.module_code;
        END IF;
    END LOOP;
END;
$preflight$;

CREATE FUNCTION public.manage_customer(
    p_action TEXT,
    p_custno TEXT,
    p_custname TEXT,
    p_address TEXT,
    p_payterm TEXT,
    p_actor_auth_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    required_right_code TEXT;
    affected_count INTEGER;
    changed_customer public.customer%ROWTYPE;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT', 'DELETE', 'RESTORE')
        OR p_custno IS NULL
        OR p_custno <> pg_catalog.btrim(p_custno)
        OR pg_catalog.btrim(p_custno) = ''
        OR pg_catalog.char_length(p_custno) > 10
        OR p_actor_auth_user_id IS NULL
        OR (p_action IN ('ADD', 'EDIT') AND (
            p_custname IS NULL
            OR pg_catalog.btrim(p_custname) = ''
            OR pg_catalog.char_length(p_custname) > 100
            OR p_address IS NULL
            OR pg_catalog.btrim(p_address) = ''
            OR pg_catalog.char_length(p_address) > 200
            OR p_payterm IS NULL
            OR p_payterm NOT IN (
                'COD', '30D', '45D', 'Net 30', 'Net 45', 'Prepaid', 'Net 15'
            )
        ))
        OR (p_action IN ('DELETE', 'RESTORE') AND (
            p_custname IS NOT NULL
            OR p_address IS NOT NULL
            OR p_payterm IS NOT NULL
        )) THEN
        RAISE EXCEPTION 'Invalid Customer request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email, actor_role.name
    INTO actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this Customer change'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'ADD' THEN
        required_right_code := 'CUSTOMER_ADD';
    ELSIF p_action = 'EDIT' THEN
        required_right_code := 'CUSTOMER_EDIT';
    ELSE
        required_right_code := 'CUSTOMER_DELETE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        WHERE module.code = 'CUSTOMER'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Customer action is unavailable in the active rights catalogue'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role = 'User' AND NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS assignment
        JOIN public.rights AS permission
          ON permission.id = assignment.right_id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'CUSTOMER'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the required Customer action right'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE'
        AND actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Only administrators can restore Customers'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.customer (custno, custname, address, payterm)
        VALUES (
            p_custno,
            pg_catalog.btrim(p_custname),
            pg_catalog.btrim(p_address),
            pg_catalog.btrim(p_payterm)
        )
        RETURNING * INTO changed_customer;
        RETURN pg_catalog.to_jsonb(changed_customer);
    ELSIF p_action = 'EDIT' THEN
        UPDATE public.customer AS target
        SET custname = pg_catalog.btrim(p_custname),
            address = pg_catalog.btrim(p_address),
            payterm = pg_catalog.btrim(p_payterm)
        WHERE target.custno = p_custno
          AND target.is_deleted = FALSE
          AND target.status = 'Active'
        RETURNING target.* INTO changed_customer;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.customer AS target
        SET is_deleted = TRUE
        WHERE target.custno = p_custno
          AND target.is_deleted = FALSE
        RETURNING target.* INTO changed_customer;
    ELSE
        UPDATE public.customer AS target
        SET is_deleted = FALSE
        WHERE target.custno = p_custno
          AND target.is_deleted = TRUE
        RETURNING target.* INTO changed_customer;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    IF affected_count <> 1 THEN
        RETURN NULL;
    END IF;
    RETURN pg_catalog.to_jsonb(changed_customer);
END;
$function$;

CREATE FUNCTION public.manage_product(
    p_action TEXT,
    p_prodcode TEXT,
    p_description TEXT,
    p_unit TEXT,
    p_actor_auth_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    required_right_code TEXT;
    affected_count INTEGER;
    changed_product public.product%ROWTYPE;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT')
        OR p_prodcode IS NULL
        OR p_prodcode <> pg_catalog.btrim(p_prodcode)
        OR pg_catalog.btrim(p_prodcode) = ''
        OR pg_catalog.char_length(p_prodcode) > 6
        OR p_description IS NULL
        OR pg_catalog.btrim(p_description) = ''
        OR pg_catalog.char_length(p_description) > 30
        OR p_unit IS NULL
        OR p_unit NOT IN ('pc', 'ea', 'mtr', 'pkg', 'ltr', 'pcs', 'pair', 'can', 'meter')
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Product request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email, actor_role.name
    INTO actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this Product change'
            USING ERRCODE = '42501';
    END IF;

    required_right_code := CASE p_action
        WHEN 'ADD' THEN 'PRODUCT_ADD'
        ELSE 'PRODUCT_EDIT'
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        WHERE module.code = 'PRODUCT'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Product action is unavailable in the active rights catalogue'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role = 'User' AND NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS assignment
        JOIN public.rights AS permission
          ON permission.id = assignment.right_id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'PRODUCT'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the required Product action right'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.product (prodcode, description, unit)
        VALUES (
            p_prodcode,
            pg_catalog.btrim(p_description),
            pg_catalog.btrim(p_unit)
        )
        RETURNING * INTO changed_product;
        RETURN pg_catalog.to_jsonb(changed_product);
    END IF;

    UPDATE public.product AS target
    SET description = pg_catalog.btrim(p_description),
        unit = pg_catalog.btrim(p_unit)
    WHERE target.prodcode = p_prodcode
      AND target.is_deleted = FALSE
    RETURNING target.* INTO changed_product;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    IF affected_count <> 1 THEN
        RETURN NULL;
    END IF;
    RETURN pg_catalog.to_jsonb(changed_product);
END;
$function$;

CREATE FUNCTION public.manage_employee(
    p_action TEXT,
    p_empno TEXT,
    p_firstname TEXT,
    p_lastname TEXT,
    p_gender TEXT,
    p_birthdate DATE,
    p_hiredate DATE,
    p_sepdate DATE,
    p_actor_auth_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    required_right_code TEXT;
    affected_count INTEGER;
    changed_employee public.employee%ROWTYPE;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT')
        OR p_empno IS NULL
        OR p_empno <> pg_catalog.btrim(p_empno)
        OR pg_catalog.btrim(p_empno) = ''
        OR pg_catalog.char_length(p_empno) > 5
        OR p_empno ~ '[[:cntrl:]]'
        OR (p_firstname IS NOT NULL AND (
            pg_catalog.char_length(pg_catalog.btrim(p_firstname)) > 15
            OR pg_catalog.btrim(p_firstname) ~ '[[:cntrl:]]'
        ))
        OR (p_lastname IS NOT NULL AND (
            pg_catalog.char_length(pg_catalog.btrim(p_lastname)) > 15
            OR pg_catalog.btrim(p_lastname) ~ '[[:cntrl:]]'
        ))
        OR (p_gender IS NOT NULL AND p_gender NOT IN ('M', 'F'))
        OR p_hiredate IS NULL
        OR (p_sepdate IS NOT NULL AND p_sepdate < p_hiredate)
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Employee request'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.email, actor_role.name
    INTO actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_email IS NULL OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION 'The acting account is not eligible for this Employee change'
            USING ERRCODE = '42501';
    END IF;

    required_right_code := CASE p_action
        WHEN 'ADD' THEN 'EMPLOYEE_ADD'
        ELSE 'EMPLOYEE_EDIT'
    END;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        WHERE module.code = 'HR'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The Employee action is unavailable in the active rights catalogue'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role = 'User' AND NOT EXISTS (
        SELECT 1
        FROM public.user_permission AS assignment
        JOIN public.rights AS permission
          ON permission.id = assignment.right_id
         AND permission.code = required_right_code
         AND permission.status = 'Active'
        JOIN public.module AS module
          ON module.id = permission.module_id
         AND module.code = 'HR'
         AND module.status = 'Active'
        JOIN public.app_user AS account
          ON account.id = assignment.user_id
         AND account.auth_user_id::TEXT = p_actor_auth_user_id::TEXT
        WHERE assignment.status = 'Active'
    ) THEN
        RAISE EXCEPTION 'The acting User does not have the required Employee action right'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.employee (
            empno, firstname, lastname, gender, birthdate, hiredate, sepdate
        )
        VALUES (
            p_empno,
            NULLIF(pg_catalog.btrim(p_firstname), ''),
            NULLIF(pg_catalog.btrim(p_lastname), ''),
            p_gender,
            p_birthdate,
            p_hiredate,
            p_sepdate
        )
        RETURNING * INTO changed_employee;
        RETURN pg_catalog.to_jsonb(changed_employee);
    END IF;

    UPDATE public.employee AS target
    SET firstname = NULLIF(pg_catalog.btrim(p_firstname), ''),
        lastname = NULLIF(pg_catalog.btrim(p_lastname), ''),
        gender = p_gender,
        birthdate = p_birthdate,
        hiredate = p_hiredate,
        sepdate = p_sepdate
    WHERE target.empno = p_empno
      AND target.status = 'Active'
      AND target.is_deleted = FALSE
    RETURNING target.* INTO changed_employee;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    IF affected_count <> 1 THEN
        RETURN NULL;
    END IF;
    RETURN pg_catalog.to_jsonb(changed_employee);
END;
$function$;

ALTER FUNCTION public.manage_customer(TEXT, TEXT, TEXT, TEXT, TEXT, UUID)
    OWNER TO postgres;
ALTER FUNCTION public.manage_product(TEXT, TEXT, TEXT, TEXT, UUID)
    OWNER TO postgres;
ALTER FUNCTION public.manage_employee(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, DATE, UUID)
    OWNER TO postgres;

REVOKE ALL PRIVILEGES ON FUNCTION public.manage_customer(
    TEXT, TEXT, TEXT, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_product(
    TEXT, TEXT, TEXT, TEXT, UUID
) FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_employee(
    TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, DATE, UUID
) FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.manage_customer(
    TEXT, TEXT, TEXT, TEXT, TEXT, UUID
) TO service_role;
GRANT EXECUTE ON FUNCTION public.manage_product(
    TEXT, TEXT, TEXT, TEXT, UUID
) TO service_role;
GRANT EXECUTE ON FUNCTION public.manage_employee(
    TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, DATE, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_customer(TEXT, TEXT, TEXT, TEXT, TEXT, UUID) IS
    'Performs actor-authenticated Customer add/edit/soft-delete/restore operations through existing Stamp, audit, and related-record protection triggers.';
COMMENT ON FUNCTION public.manage_product(TEXT, TEXT, TEXT, TEXT, UUID) IS
    'Performs actor-authenticated Product add/edit operations through the existing Stamp and audit triggers.';
COMMENT ON FUNCTION public.manage_employee(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, DATE, DATE, UUID) IS
    'Performs actor-authenticated Employee add/edit operations through the existing Stamp and audit triggers without changing Employee Number.';
