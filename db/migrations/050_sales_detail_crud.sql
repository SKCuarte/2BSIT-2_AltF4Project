-- Add audited Sales Detail mutations for the lowercase professor schema.
DO $preflight$
DECLARE
    expected_column RECORD;
    expected_type RECORD;
    expected_trigger RECORD;
BEGIN
    IF pg_catalog.to_regclass('public.sales') IS NULL
        OR pg_catalog.to_regclass('public.salesdetail') IS NULL
        OR pg_catalog.to_regclass('public.product') IS NULL
        OR pg_catalog.to_regclass('public.pricehist') IS NULL
        OR pg_catalog.to_regclass('public.app_user') IS NULL
        OR pg_catalog.to_regclass('public.role') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL
        OR pg_catalog.to_regclass('public.user_permission') IS NULL
        OR pg_catalog.to_regclass('public.audit_log') IS NULL
        OR pg_catalog.to_regclass('public.sales_active') IS NULL
        OR pg_catalog.to_regclass('public.salesdetail_active') IS NULL
        OR pg_catalog.to_regclass('public.product_active') IS NULL
        OR pg_catalog.to_regclass('public.pricehist_active') IS NULL THEN
        RAISE EXCEPTION
            'Sales Detail CRUD requires the existing lowercase Sales schema, active views, authorization, and audit tables';
    END IF;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('sales', 'transno'),
            ('sales', 'salesdate'),
            ('sales', 'is_deleted'),
            ('salesdetail', 'transno'),
            ('salesdetail', 'prodcode'),
            ('salesdetail', 'quantity'),
            ('salesdetail', 'is_deleted'),
            ('salesdetail', 'stamp'),
            ('product', 'prodcode'),
            ('product', 'is_deleted'),
            ('pricehist', 'effdate'),
            ('pricehist', 'prodcode'),
            ('pricehist', 'unitprice'),
            ('pricehist', 'is_deleted'),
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
            ('rights', 'action'),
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
                'Sales Detail CRUD requires column public.%.%',
                expected_column.table_name, expected_column.column_name;
        END IF;
    END LOOP;

    FOR expected_type IN
        SELECT *
        FROM (VALUES
            ('sales', 'transno', 'character varying(8)'),
            ('sales', 'salesdate', 'date'),
            ('salesdetail', 'transno', 'character varying(8)'),
            ('salesdetail', 'prodcode', 'character varying(6)'),
            ('salesdetail', 'quantity', 'numeric(10,2)'),
            ('product', 'prodcode', 'character varying(6)'),
            ('pricehist', 'effdate', 'date'),
            ('pricehist', 'prodcode', 'character varying(6)'),
            ('pricehist', 'unitprice', 'numeric(10,2)')
        ) AS required_types(table_name, column_name, formatted_type)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid =
                pg_catalog.to_regclass('public.' || expected_type.table_name)
              AND attribute.attname = expected_type.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
              AND pg_catalog.format_type(
                    attribute.atttypid, attribute.atttypmod
                  ) = expected_type.formatted_type
        ) THEN
            RAISE EXCEPTION
                'Sales Detail CRUD requires public.%.% to be %',
                expected_type.table_name, expected_type.column_name,
                expected_type.formatted_type;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS primary_key
        WHERE primary_key.conrelid = 'public.salesdetail'::REGCLASS
          AND primary_key.contype = 'p'
          AND primary_key.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.salesdetail'::REGCLASS
                    AND attribute.attname = 'transno'
                    AND NOT attribute.attisdropped
              ),
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.salesdetail'::REGCLASS
                    AND attribute.attname = 'prodcode'
                    AND NOT attribute.attisdropped
              )
          ]::SMALLINT[]
    ) THEN
        RAISE EXCEPTION
            'Sales Detail CRUD requires the (transno, prodcode) primary key';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS primary_key
        WHERE primary_key.conrelid = 'public.pricehist'::REGCLASS
          AND primary_key.contype = 'p'
          AND primary_key.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.pricehist'::REGCLASS
                    AND attribute.attname = 'effdate'
                    AND NOT attribute.attisdropped
              ),
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.pricehist'::REGCLASS
                    AND attribute.attname = 'prodcode'
                    AND NOT attribute.attisdropped
              )
          ]::SMALLINT[]
    ) THEN
        RAISE EXCEPTION
            'Sales Detail CRUD requires the (effdate, prodcode) Price History primary key';
    END IF;

    IF pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_block_hard_delete()') IS NULL
        OR pg_catalog.to_regprocedure('public.manage_sales_detail(text,text,text,text,numeric,uuid)') IS NOT NULL THEN
        RAISE EXCEPTION
            'Sales Detail CRUD requires the existing audit triggers and no prior manage_sales_detail function';
    END IF;

    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('public.trg_set_stamp()', 'stamp'),
            ('public.trg_audit_log()', 'audit'),
            ('public.trg_block_hard_delete()', 'hard delete')
        ) AS required_triggers(function_signature, purpose)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            WHERE trigger_info.tgrelid = 'public.salesdetail'::REGCLASS
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure(expected_trigger.function_signature)
        ) THEN
            RAISE EXCEPTION
                'Sales Detail CRUD requires its existing % trigger',
                expected_trigger.purpose;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'VIEW_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'ADD_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'EDIT_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) OR NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission
          ON permission.module_id = module.id
         AND permission.action = 'DELETE_SALE_DETAIL'
         AND permission.status = 'Active'
        WHERE module.code = 'SALES'
          AND module.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'Sales Detail CRUD requires the existing Add, Edit, and Delete Sale Detail rights';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.manage_sales_detail(
    p_action TEXT,
    p_transno TEXT,
    p_old_prodcode TEXT,
    p_new_prodcode TEXT,
    p_quantity NUMERIC,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_id UUID;
    actor_email TEXT;
    actor_role TEXT;
    required_action TEXT;
    required_right_id BIGINT;
    sale_date DATE;
    sale_is_deleted BOOLEAN;
    detail_is_deleted BOOLEAN;
    product_is_deleted BOOLEAN;
    applicable_unit_price NUMERIC(10,2);
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT', 'DELETE')
        OR p_transno IS NULL
        OR pg_catalog.btrim(p_transno) = ''
        OR p_transno <> pg_catalog.btrim(p_transno)
        OR pg_catalog.char_length(p_transno) > 8
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Sales Detail request'
            USING ERRCODE = '22023';
    END IF;

    IF p_action = 'ADD' THEN
        required_action := 'ADD_SALE_DETAIL';
        IF p_old_prodcode IS NOT NULL
            OR p_new_prodcode IS NULL
            OR p_quantity IS NULL THEN
            RAISE EXCEPTION 'Invalid Sales Detail add request'
                USING ERRCODE = '22023';
        END IF;
    ELSIF p_action = 'EDIT' THEN
        required_action := 'EDIT_SALE_DETAIL';
        IF p_old_prodcode IS NULL OR p_new_prodcode IS NULL
            OR p_quantity IS NULL THEN
            RAISE EXCEPTION 'Invalid Sales Detail edit request'
                USING ERRCODE = '22023';
        END IF;
    ELSE
        required_action := 'DELETE_SALE_DETAIL';
        IF p_old_prodcode IS NULL
            OR p_new_prodcode IS NOT NULL
            OR p_quantity IS NOT NULL THEN
            RAISE EXCEPTION 'Invalid Sales Detail delete request'
                USING ERRCODE = '22023';
        END IF;
    END IF;

    IF (p_old_prodcode IS NOT NULL
            AND (p_old_prodcode <> pg_catalog.btrim(p_old_prodcode)
                 OR pg_catalog.btrim(p_old_prodcode) = ''
                 OR pg_catalog.char_length(p_old_prodcode) > 6))
        OR (p_new_prodcode IS NOT NULL
            AND (p_new_prodcode <> pg_catalog.btrim(p_new_prodcode)
                 OR pg_catalog.btrim(p_new_prodcode) = ''
                 OR pg_catalog.char_length(p_new_prodcode) > 6))
        OR (p_action IN ('ADD', 'EDIT') AND (
            p_quantity <= 0
            OR p_quantity > 99999999.99
            OR pg_catalog.scale(p_quantity) > 2
        )) THEN
        RAISE EXCEPTION 'Invalid Sales Detail values'
            USING ERRCODE = '22023';
    END IF;

    SELECT actor.id, actor.email, actor_role.name
    INTO actor_id, actor_email, actor_role
    FROM public.app_user AS actor
    JOIN public.role AS actor_role
      ON actor_role.id = actor.role_id
     AND actor_role.name IN ('User', 'Admin', 'Superadmin')
     AND actor_role.status = 'Active'
    WHERE actor.auth_user_id = p_actor_auth_user_id
      AND actor.status = 'Active'
      AND actor.approval_status = 'Approved'
      AND actor.is_blocked = FALSE
    FOR UPDATE OF actor;

    IF actor_id IS NULL
        OR actor_email IS NULL
        OR pg_catalog.btrim(actor_email) = '' THEN
        RAISE EXCEPTION
            'The signed-in account is not an active, approved application user'
            USING ERRCODE = '42501';
    END IF;

    SELECT permission.id
    INTO required_right_id
    FROM public.module AS module
    JOIN public.rights AS permission
      ON permission.module_id = module.id
     AND permission.action = required_action
     AND permission.status = 'Active'
    WHERE module.code = 'SALES'
      AND module.status = 'Active'
    LIMIT 1;

    IF required_right_id IS NULL THEN
        RAISE EXCEPTION 'The requested Sales Detail action is unavailable'
            USING ERRCODE = '42501';
    END IF;

    IF actor_role NOT IN ('Superadmin', 'Admin')
        AND NOT EXISTS (
            SELECT 1
            FROM public.user_permission AS assignment
            WHERE assignment.user_id = actor_id
              AND assignment.right_id = required_right_id
              AND assignment.status = 'Active'
        ) THEN
        RAISE EXCEPTION 'You do not have permission for this Sales Detail action'
            USING ERRCODE = '42501';
    END IF;

    SELECT sale.salesdate, sale.is_deleted
    INTO sale_date, sale_is_deleted
    FROM public.sales AS sale
    WHERE sale.transno = p_transno
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The selected Sale could not be found'
            USING ERRCODE = 'P0002';
    END IF;
    IF sale_is_deleted THEN
        RAISE EXCEPTION 'Sale Details cannot be changed for an inactive Sale'
            USING ERRCODE = '55000';
    END IF;

    IF p_action IN ('EDIT', 'DELETE') THEN
        SELECT detail.is_deleted
        INTO detail_is_deleted
        FROM public.salesdetail AS detail
        WHERE detail.transno = p_transno
          AND detail.prodcode = p_old_prodcode
        FOR UPDATE;

        IF NOT FOUND OR detail_is_deleted THEN
            RAISE EXCEPTION 'The active Sale Detail could not be found'
                USING ERRCODE = 'P0002';
        END IF;
    END IF;

    IF p_action IN ('ADD', 'EDIT') THEN
        SELECT product.is_deleted
        INTO product_is_deleted
        FROM public.product AS product
        WHERE product.prodcode = p_new_prodcode
        FOR SHARE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'The selected Product could not be found'
                USING ERRCODE = '23503';
        END IF;
        IF product_is_deleted
            AND (p_action = 'ADD' OR p_new_prodcode <> p_old_prodcode) THEN
            RAISE EXCEPTION 'Select an active Product'
                USING ERRCODE = '23503';
        END IF;

        IF p_action = 'ADD' OR p_new_prodcode <> p_old_prodcode THEN
            IF EXISTS (
                SELECT 1
                FROM public.salesdetail AS existing_detail
                WHERE existing_detail.transno = p_transno
                  AND existing_detail.prodcode = p_new_prodcode
            ) THEN
                RAISE EXCEPTION 'This Product already exists on the Sale'
                    USING ERRCODE = '23505';
            END IF;
        END IF;

        IF sale_date IS NULL THEN
            RAISE EXCEPTION
                'No applicable historical price exists for this Product on the Sales Date'
                USING ERRCODE = 'P0001';
        END IF;

        SELECT history.unitprice
        INTO applicable_unit_price
        FROM public.pricehist AS history
        WHERE history.prodcode = p_new_prodcode
          AND history.effdate <= sale_date
          AND history.is_deleted = FALSE
        ORDER BY history.effdate DESC
        LIMIT 1
        FOR SHARE;

        IF NOT FOUND OR applicable_unit_price IS NULL THEN
            RAISE EXCEPTION
                'No applicable historical price exists for this Product on the Sales Date'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        INSERT INTO public.salesdetail (transno, prodcode, quantity)
        VALUES (p_transno, p_new_prodcode, p_quantity);
    ELSIF p_action = 'EDIT' THEN
        UPDATE public.salesdetail
        SET prodcode = p_new_prodcode,
            quantity = p_quantity
        WHERE transno = p_transno
          AND prodcode = p_old_prodcode
          AND is_deleted = FALSE;
    ELSE
        UPDATE public.salesdetail
        SET is_deleted = TRUE
        WHERE transno = p_transno
          AND prodcode = p_old_prodcode
          AND is_deleted = FALSE;
    END IF;

    GET DIAGNOSTICS affected_count = ROW_COUNT;
    RETURN affected_count = 1;
END;
$function$;

ALTER FUNCTION public.manage_sales_detail(
    TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID
) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_sales_detail(
    TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_sales_detail(
    TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_sales_detail(
    TEXT, TEXT, TEXT, TEXT, NUMERIC, UUID
) IS
    'Atomically adds, edits, or soft-deletes Sales Detail rows after checking the matching SALES right and the latest PRICEHIST row effective on or before the Sale date. Unit price and totals remain derived; existing stamp and audit triggers record the actor. Callable only by service_role.';
