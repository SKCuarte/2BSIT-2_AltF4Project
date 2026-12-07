-- Add audited Price History mutations for the lowercase professor schema.
-- Date-key changes are performed in one UPDATE, and soft delete/restore retain
-- the existing Price History row and its trigger-generated audit history.
DO $preflight$
DECLARE
    required_table TEXT;
    required_column TEXT;
    expected_column RECORD;
    expected_function RECORD;
    expected_trigger RECORD;
BEGIN
    IF to_regclass('public.pricehist') IS NULL
        OR to_regclass('public.product') IS NULL
        OR to_regclass('public.app_user') IS NULL
        OR to_regclass('public.role') IS NULL THEN
        RAISE EXCEPTION
            'Price History CRUD requires public.pricehist, public.product, public.app_user, and public.role';
    END IF;

    FOREACH required_table IN ARRAY
        ARRAY['pricehist', 'product', 'app_user', 'role']
    LOOP
        FOREACH required_column IN ARRAY CASE required_table
            WHEN 'pricehist' THEN ARRAY[
                'effdate', 'prodcode', 'unitprice', 'is_deleted', 'stamp'
            ]
            WHEN 'product' THEN ARRAY['prodcode']
            WHEN 'app_user' THEN ARRAY[
                'auth_user_id', 'email', 'role_id', 'status',
                'approval_status', 'is_blocked'
            ]
            ELSE ARRAY['id', 'name', 'status']
        END
        LOOP
            IF NOT EXISTS (
                SELECT 1
                FROM pg_catalog.pg_attribute AS attribute
                WHERE attribute.attrelid =
                    pg_catalog.to_regclass('public.' || required_table)
                  AND attribute.attname = required_column
                  AND attribute.attnum > 0
                  AND NOT attribute.attisdropped
            ) THEN
                RAISE EXCEPTION
                    'Price History CRUD requires column public.%.%',
                    required_table, required_column;
            END IF;
        END LOOP;
    END LOOP;

    FOR expected_column IN
        SELECT *
        FROM (VALUES
            ('effdate', 'date', TRUE),
            ('prodcode', 'character varying(6)', TRUE),
            ('unitprice', 'numeric(10,2)', FALSE),
            ('is_deleted', 'boolean', TRUE),
            ('stamp', 'character varying(60)', FALSE)
        ) AS pricehist_columns(column_name, formatted_type, is_not_null)
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.pricehist'::regclass
              AND attribute.attname = expected_column.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
              AND pg_catalog.format_type(
                    attribute.atttypid, attribute.atttypmod
                  ) = expected_column.formatted_type
              AND attribute.attnotnull = expected_column.is_not_null
        ) THEN
            RAISE EXCEPTION
                'Price History CRUD requires public.pricehist.% to be % with the expected nullability',
                expected_column.column_name, expected_column.formatted_type;
        END IF;
    END LOOP;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute AS attribute
        JOIN pg_catalog.pg_attrdef AS default_info
          ON default_info.adrelid = attribute.attrelid
         AND default_info.adnum = attribute.attnum
        WHERE attribute.attrelid = 'public.pricehist'::regclass
          AND attribute.attname = 'is_deleted'
          AND pg_catalog.pg_get_expr(
                default_info.adbin, default_info.adrelid
              ) = 'false'
    ) THEN
        RAISE EXCEPTION
            'Price History CRUD requires public.pricehist.is_deleted DEFAULT FALSE';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS pricehist_pk
        WHERE pricehist_pk.conrelid = 'public.pricehist'::regclass
          AND pricehist_pk.contype = 'p'
          AND pricehist_pk.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.pricehist'::regclass
                    AND attribute.attname = 'effdate'
                    AND NOT attribute.attisdropped
              ),
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.pricehist'::regclass
                    AND attribute.attname = 'prodcode'
                    AND NOT attribute.attisdropped
              )
          ]::SMALLINT[]
    ) THEN
        RAISE EXCEPTION
            'Price History CRUD requires primary key (effdate, prodcode) on public.pricehist';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_constraint AS pricehist_product_fk
        WHERE pricehist_product_fk.conrelid = 'public.pricehist'::regclass
          AND pricehist_product_fk.confrelid = 'public.product'::regclass
          AND pricehist_product_fk.contype = 'f'
          AND pricehist_product_fk.conkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.pricehist'::regclass
                    AND attribute.attname = 'prodcode'
                    AND NOT attribute.attisdropped
              )
          ]::SMALLINT[]
          AND pricehist_product_fk.confkey = ARRAY[
              (
                  SELECT attribute.attnum::SMALLINT
                  FROM pg_catalog.pg_attribute AS attribute
                  WHERE attribute.attrelid = 'public.product'::regclass
                    AND attribute.attname = 'prodcode'
                    AND NOT attribute.attisdropped
              )
          ]::SMALLINT[]
          AND pricehist_product_fk.confdeltype = 'a'
    ) THEN
        RAISE EXCEPTION
            'Price History CRUD requires the non-cascading Price History to Product foreign key';
    END IF;

    IF pg_catalog.to_regclass('public.audit_log') IS NULL
        OR NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_class AS relation
            WHERE relation.oid = pg_catalog.to_regclass('public.pricehist_active')
              AND relation.relkind = 'v'
        ) THEN
        RAISE EXCEPTION
            'Price History CRUD requires public.audit_log and public.pricehist_active';
    END IF;

    IF pg_catalog.to_regprocedure('public.audit_user()') IS NULL
        OR pg_catalog.to_regprocedure('public.audit_stamp(text)') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_set_stamp()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_audit_log()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_sync_hopedb_status()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_block_hard_delete()') IS NULL
        OR pg_catalog.to_regprocedure('public.trg_check_children()') IS NULL THEN
        RAISE EXCEPTION
            'Price History CRUD requires the established audit, status synchronization, and protection functions';
    END IF;

    -- These fingerprints and function metadata match the verified MAIN definitions.
    FOR expected_function IN
        SELECT *
        FROM (VALUES
            ('public.audit_user()', 'text', 'sql', 's',
                '83056a58cb561cf658979cba1afc5c8b',
                ARRAY['search_path=pg_catalog']::TEXT[]),
            ('public.audit_stamp(text)', 'text', 'sql', 's',
                '6de5fe868ee73bb79f064238a9ad245b',
                ARRAY['search_path=pg_catalog']::TEXT[]),
            ('public.trg_set_stamp()', 'trigger', 'plpgsql', 'v',
                '762faa2a2da762ebf807018577a1f2ba',
                ARRAY['search_path=pg_catalog, public']::TEXT[]),
            ('public.trg_audit_log()', 'trigger', 'plpgsql', 'v',
                '6a39187d5f22ac41306ff55fc9dd9c45',
                ARRAY['search_path=pg_catalog, public']::TEXT[]),
            ('public.trg_sync_hopedb_status()', 'trigger', 'plpgsql', 'v',
                'f922427d5a1dd3486ffe8ccadcbb5b2d',
                ARRAY['search_path=pg_catalog, public']::TEXT[])
        ) AS expected_functions(
            function_signature, return_type, language_name, volatility,
            body_md5, proconfig
        )
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_proc AS function_info
            JOIN pg_catalog.pg_language AS language_info
              ON language_info.oid = function_info.prolang
            WHERE function_info.oid =
                pg_catalog.to_regprocedure(expected_function.function_signature)
              AND function_info.prorettype =
                pg_catalog.to_regtype(expected_function.return_type)
              AND language_info.lanname = expected_function.language_name
              AND function_info.provolatile = expected_function.volatility
              AND function_info.prokind = 'f'
              AND function_info.proretset = FALSE
              AND function_info.proparallel = 'u'
              AND function_info.proleakproof = FALSE
              AND function_info.procost = 100::pg_catalog.float4
              AND function_info.prosupport = 0::pg_catalog.regproc
              AND NOT function_info.proisstrict
              AND NOT function_info.prosecdef
              AND function_info.proconfig = expected_function.proconfig
              AND pg_catalog.md5(pg_catalog.btrim(
                    pg_catalog.regexp_replace(
                        function_info.prosrc, '[[:space:]]+', ' ', 'g'
                    )
                  )) = expected_function.body_md5
        ) THEN
            RAISE EXCEPTION
                'Price History CRUD requires the expected definition of function %',
                expected_function.function_signature;
        END IF;
    END LOOP;

    IF (
        SELECT COUNT(*)
        FROM pg_catalog.pg_trigger AS trigger_info
        JOIN pg_catalog.pg_class AS table_info
          ON table_info.oid = trigger_info.tgrelid
        JOIN pg_catalog.pg_namespace AS table_schema
          ON table_schema.oid = table_info.relnamespace
        WHERE table_schema.nspname = 'public'
          AND table_info.relname = 'pricehist'
          AND NOT trigger_info.tgisinternal
    ) <> 6 THEN
        RAISE EXCEPTION
            'Price History CRUD requires exactly the six verified public.pricehist triggers';
    END IF;

    -- tgtype encodes ROW=1, BEFORE=2, INSERT=4, DELETE=8,
    -- UPDATE=16, and TRUNCATE=32.
    FOR expected_trigger IN
        SELECT *
        FROM (VALUES
            ('pricehist_bu_check', 19::SMALLINT,
                'public.trg_check_children()', 0, ''),
            ('pricehist_biu_stamp', 23::SMALLINT,
                'public.trg_set_stamp()', 0, ''),
            ('pricehist_biu_sync_status', 23::SMALLINT,
                'public.trg_sync_hopedb_status()', 0, ''),
            ('pricehist_bd_block', 11::SMALLINT,
                'public.trg_block_hard_delete()', 0, ''),
            ('pricehist_bt_block', 34::SMALLINT,
                'public.trg_block_hard_delete()', 0, ''),
            ('pricehist_aiu_audit', 21::SMALLINT,
                'public.trg_audit_log()', 2, '656666646174650070726f64636f646500')
        ) AS expected_triggers(
            trigger_name, trigger_type, function_signature,
            argument_count, argument_hex
        )
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_trigger AS trigger_info
            JOIN pg_catalog.pg_class AS table_info
              ON table_info.oid = trigger_info.tgrelid
            JOIN pg_catalog.pg_namespace AS table_schema
              ON table_schema.oid = table_info.relnamespace
            WHERE table_schema.nspname = 'public'
              AND table_info.relname = 'pricehist'
              AND trigger_info.tgname = expected_trigger.trigger_name
              AND NOT trigger_info.tgisinternal
              AND trigger_info.tgenabled IN ('O', 'A')
              AND trigger_info.tgtype = expected_trigger.trigger_type
              AND trigger_info.tgfoid =
                  pg_catalog.to_regprocedure(expected_trigger.function_signature)
              AND trigger_info.tgnargs = expected_trigger.argument_count
              AND pg_catalog.encode(trigger_info.tgargs, 'hex') =
                  expected_trigger.argument_hex
              AND trigger_info.tgqual IS NULL
        ) THEN
            RAISE EXCEPTION
                'Price History CRUD requires the expected enabled definition for trigger public.pricehist.%',
                expected_trigger.trigger_name;
        END IF;
    END LOOP;

    IF pg_catalog.to_regprocedure(
        'public.manage_price_history(text, text, date, date, numeric, uuid)'
    ) IS NOT NULL THEN
        RAISE EXCEPTION
            'public.manage_price_history already exists; refusing to replace it';
    END IF;
END;
$preflight$;

CREATE FUNCTION public.manage_price_history(
    p_action TEXT,
    p_prodcode TEXT,
    p_old_effdate DATE,
    p_new_effdate DATE,
    p_unitprice NUMERIC,
    p_actor_auth_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    actor_email TEXT;
    actor_role TEXT;
    affected_count INTEGER;
BEGIN
    IF p_action IS NULL
        OR p_action NOT IN ('ADD', 'EDIT', 'DELETE', 'RESTORE')
        OR p_prodcode IS NULL
        OR pg_catalog.btrim(p_prodcode) = ''
        OR p_prodcode <> pg_catalog.btrim(p_prodcode)
        OR pg_catalog.char_length(p_prodcode) > 6
        OR p_actor_auth_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid Price History request'
            USING ERRCODE = '22023';
    END IF;

    IF p_action IN ('ADD', 'EDIT') THEN
        IF p_new_effdate IS NULL
            OR p_unitprice IS NULL
            OR p_unitprice <= 0
            OR p_unitprice >= 100000000
            OR pg_catalog.scale(p_unitprice) > 2
            OR (p_action = 'ADD' AND p_old_effdate IS NOT NULL)
            OR (p_action = 'EDIT' AND p_old_effdate IS NULL) THEN
            RAISE EXCEPTION 'Invalid Price History values'
                USING ERRCODE = '22023';
        END IF;
    ELSIF p_old_effdate IS NULL
        OR p_new_effdate IS NOT NULL
        OR p_unitprice IS NOT NULL THEN
        RAISE EXCEPTION 'Invalid Price History transition'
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
        RAISE EXCEPTION 'The acting account is not eligible for this Price History change'
            USING ERRCODE = '42501';
    END IF;

    IF p_action = 'RESTORE'
        AND actor_role NOT IN ('Admin', 'Superadmin') THEN
        RAISE EXCEPTION 'Only administrators can restore Price History records'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_catalog.set_config('app.username', actor_email, TRUE);

    IF p_action = 'ADD' THEN
        IF EXISTS (
            SELECT 1
            FROM public.pricehist AS history
            WHERE history.prodcode = p_prodcode
              AND history.effdate = p_new_effdate
        ) THEN
            RAISE EXCEPTION 'A Price History record already exists for this effective date'
                USING ERRCODE = '23505';
        END IF;

        INSERT INTO public.pricehist (effdate, prodcode, unitprice)
        VALUES (p_new_effdate, p_prodcode, p_unitprice);
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSIF p_action = 'EDIT' THEN
        IF p_old_effdate IS DISTINCT FROM p_new_effdate
            AND EXISTS (
                SELECT 1
                FROM public.pricehist AS history
                WHERE history.prodcode = p_prodcode
                  AND history.effdate = p_new_effdate
            ) THEN
            RAISE EXCEPTION 'A Price History record already exists for this effective date'
                USING ERRCODE = '23505';
        END IF;

        UPDATE public.pricehist AS history
        SET effdate = p_new_effdate,
            unitprice = p_unitprice
        WHERE history.prodcode = p_prodcode
          AND history.effdate = p_old_effdate
          AND history.is_deleted = FALSE;
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSIF p_action = 'DELETE' THEN
        UPDATE public.pricehist AS history
        SET is_deleted = TRUE
        WHERE history.prodcode = p_prodcode
          AND history.effdate = p_old_effdate
          AND history.is_deleted = FALSE;
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    ELSE
        UPDATE public.pricehist AS history
        SET is_deleted = FALSE
        WHERE history.prodcode = p_prodcode
          AND history.effdate = p_old_effdate
          AND history.is_deleted = TRUE;
        GET DIAGNOSTICS affected_count = ROW_COUNT;
        RETURN affected_count = 1;
    END IF;
END;
$function$;

ALTER FUNCTION public.manage_price_history(
    TEXT, TEXT, DATE, DATE, NUMERIC, UUID
) OWNER TO postgres;
REVOKE ALL PRIVILEGES ON FUNCTION public.manage_price_history(
    TEXT, TEXT, DATE, DATE, NUMERIC, UUID
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.manage_price_history(
    TEXT, TEXT, DATE, DATE, NUMERIC, UUID
) TO service_role;

COMMENT ON FUNCTION public.manage_price_history(
    TEXT, TEXT, DATE, DATE, NUMERIC, UUID
) IS
    'Performs atomic, audited Price History add/edit/soft-delete/restore operations. Date edits update the composite key in one statement; restore is restricted to Admin and Superadmin. Callable only by service_role.';
