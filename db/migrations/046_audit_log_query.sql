DO $preflight$
DECLARE
    identifier_column TEXT;
    actor_column TEXT;
    timestamp_column TEXT;
BEGIN
    IF pg_catalog.to_regclass('public.audit_log') IS NULL THEN
        RAISE EXCEPTION
            'Audit-log query requires the separately provisioned public.audit_log; this migration does not create audit objects';
    END IF;

    IF pg_catalog.to_regclass('public.v_user_effective_rights') IS NULL
        OR pg_catalog.to_regclass('public.module') IS NULL
        OR pg_catalog.to_regclass('public.rights') IS NULL THEN
        RAISE EXCEPTION
            'Audit-log query requires the existing effective-rights catalogue';
    END IF;

    SELECT attribute.attname
    INTO identifier_column
    FROM pg_catalog.pg_constraint AS constraint_info
    JOIN pg_catalog.pg_attribute AS attribute
      ON attribute.attrelid = constraint_info.conrelid
     AND attribute.attnum = constraint_info.conkey[1]
    WHERE constraint_info.conrelid = pg_catalog.to_regclass('public.audit_log')
      AND constraint_info.contype = 'p'
      AND pg_catalog.cardinality(constraint_info.conkey) = 1
      AND attribute.attname IN ('id', 'audit_id')
      AND attribute.atttypid = 'pg_catalog.int8'::pg_catalog.regtype;

    IF identifier_column = 'id' THEN
        actor_column := 'app_user';
        timestamp_column := 'occurred_at';
    ELSIF identifier_column = 'audit_id' THEN
        actor_column := 'action_by';
        timestamp_column := 'action_at';
    ELSE
        RAISE EXCEPTION
            'Unsupported audit_log primary key; expected a single BIGINT id or audit_id';
    END IF;

    IF EXISTS (
        SELECT required.column_name
        FROM pg_catalog.unnest(
            ARRAY['table_name', 'action', 'record_key', actor_column]
        ) AS required(column_name)
        WHERE NOT EXISTS (
            SELECT 1
            FROM pg_catalog.pg_attribute AS attribute
            WHERE attribute.attrelid = pg_catalog.to_regclass('public.audit_log')
              AND attribute.attname = required.column_name
              AND attribute.attnum > 0
              AND NOT attribute.attisdropped
              AND attribute.atttypid IN (
                  'pg_catalog.text'::pg_catalog.regtype,
                  'pg_catalog.varchar'::pg_catalog.regtype
              )
        )
    ) OR NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_attribute AS attribute
        WHERE attribute.attrelid = pg_catalog.to_regclass('public.audit_log')
          AND attribute.attname = timestamp_column
          AND attribute.attnum > 0
          AND NOT attribute.attisdropped
          AND attribute.atttypid = 'pg_catalog.timestamptz'::pg_catalog.regtype
    ) THEN
        RAISE EXCEPTION
            'Unsupported audit_log columns; review the live audit schema before applying this query migration';
    END IF;

    IF NOT pg_catalog.has_table_privilege(
        CURRENT_USER, 'public.audit_log', 'SELECT'
    ) THEN
        RAISE EXCEPTION
            'The migration owner must be able to read public.audit_log for the authorized query function';
    END IF;
END;
$preflight$;

INSERT INTO public.module (code, name, sort_order)
SELECT 'AUDIT', 'Audit Log', COALESCE(MAX(sort_order), 0) + 1
FROM public.module
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.rights (code, module_id, action, label, sort_order)
SELECT 'AUDIT_LOG_VIEW',
       module.id,
       'VIEW',
       'View Audit Log',
       COALESCE((
           SELECT MAX(permission_right.sort_order)
           FROM public.rights AS permission_right
           WHERE permission_right.module_id = module.id
       ), 0) + 1
FROM public.module AS module
WHERE module.code = 'AUDIT'
ON CONFLICT (code) DO NOTHING;

DO $permission_check$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.module AS module
        JOIN public.rights AS permission_right
          ON permission_right.module_id = module.id
        WHERE module.code = 'AUDIT'
          AND module.name = 'Audit Log'
          AND module.status = 'Active'
          AND permission_right.code = 'AUDIT_LOG_VIEW'
          AND permission_right.action = 'VIEW'
          AND permission_right.status = 'Active'
    ) THEN
        RAISE EXCEPTION
            'AUDIT_LOG_VIEW must be an active VIEW right in the active Audit Log module';
    END IF;
END;
$permission_check$;

DO $rights_rpc_limit$
DECLARE
    app_user_id_type TEXT;
    function_signature TEXT;
    function_definition TEXT;
    existing_limit TEXT := 'cardinality(p_right_ids) > 36';
    active_catalogue_limit TEXT :=
        'cardinality(p_right_ids) > (
                    SELECT COUNT(*)::INTEGER
                    FROM public.rights AS permission_right
                    JOIN public.module AS module
                      ON module.id = permission_right.module_id
                    WHERE permission_right.status = ''Active''
                      AND module.status = ''Active''
                )';
BEGIN
    SELECT pg_catalog.format_type(attribute.atttypid, attribute.atttypmod)
    INTO app_user_id_type
    FROM pg_catalog.pg_attribute AS attribute
    WHERE attribute.attrelid = 'public.app_user'::pg_catalog.regclass
      AND attribute.attname = 'id'
      AND attribute.attnum > 0
      AND NOT attribute.attisdropped;

    IF app_user_id_type NOT IN ('bigint', 'uuid') THEN
        RAISE EXCEPTION
            'Audit permission requires a supported BIGINT or UUID app_user identifier';
    END IF;

    function_signature := pg_catalog.format(
        'public.manage_user_permissions(%s, %s, bigint[])',
        app_user_id_type,
        app_user_id_type
    );

    IF pg_catalog.to_regprocedure(function_signature) IS NULL THEN
        RAISE EXCEPTION
            'Audit permission requires the existing manage_user_permissions RPC';
    END IF;

    function_definition := pg_catalog.pg_get_functiondef(
        pg_catalog.to_regprocedure(function_signature)
    );

    IF pg_catalog.strpos(function_definition, existing_limit) = 0 THEN
        RAISE EXCEPTION
            'The existing permission RPC limit changed; review it before adding AUDIT_LOG_VIEW';
    END IF;

    function_definition := pg_catalog.replace(
        function_definition,
        existing_limit,
        active_catalogue_limit
    );
    EXECUTE function_definition;
END;
$rights_rpc_limit$;

CREATE OR REPLACE FUNCTION public.audit_log_query(
    p_actor_user_id BIGINT,
    p_start_date DATE DEFAULT NULL,
    p_end_date DATE DEFAULT NULL,
    p_table_name TEXT DEFAULT NULL,
    p_action TEXT DEFAULT NULL,
    p_actor TEXT DEFAULT NULL
)
RETURNS TABLE (
    audit_identifier BIGINT,
    occurred_at TIMESTAMPTZ,
    table_name TEXT,
    action TEXT,
    actor TEXT,
    record_key TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
    identifier_column TEXT;
    actor_column TEXT;
    timestamp_column TEXT;
BEGIN
    IF p_actor_user_id IS NULL
       OR NOT EXISTS (
           SELECT 1
           FROM public.v_user_effective_rights AS effective_right
           WHERE effective_right.user_id = p_actor_user_id
             AND effective_right.right_code = 'AUDIT_LOG_VIEW'
             AND effective_right.granted
       ) THEN
        RAISE EXCEPTION 'User is not authorized to view the audit log'
            USING ERRCODE = '42501';
    END IF;

    IF p_start_date IS NOT NULL
       AND p_end_date IS NOT NULL
       AND p_start_date > p_end_date THEN
        RAISE EXCEPTION 'Audit-log start date must not follow end date'
            USING ERRCODE = '22023';
    END IF;

    IF pg_catalog.to_regclass('public.audit_log') IS NULL THEN
        RAISE EXCEPTION 'The separately provisioned public.audit_log is unavailable';
    END IF;

    SELECT attribute.attname
    INTO identifier_column
    FROM pg_catalog.pg_constraint AS constraint_info
    JOIN pg_catalog.pg_attribute AS attribute
      ON attribute.attrelid = constraint_info.conrelid
     AND attribute.attnum = constraint_info.conkey[1]
    WHERE constraint_info.conrelid = pg_catalog.to_regclass('public.audit_log')
      AND constraint_info.contype = 'p'
      AND pg_catalog.cardinality(constraint_info.conkey) = 1
      AND attribute.attname IN ('id', 'audit_id')
      AND attribute.atttypid = 'pg_catalog.int8'::pg_catalog.regtype;

    IF identifier_column = 'id' THEN
        actor_column := 'app_user';
        timestamp_column := 'occurred_at';
    ELSIF identifier_column = 'audit_id' THEN
        actor_column := 'action_by';
        timestamp_column := 'action_at';
    ELSE
        RAISE EXCEPTION
            'Unsupported audit_log primary key; expected a single BIGINT id or audit_id';
    END IF;

    RETURN QUERY EXECUTE pg_catalog.format(
        'SELECT audit_row.%1$I::BIGINT,
                audit_row.%2$I::TIMESTAMPTZ,
                audit_row.table_name::TEXT,
                audit_row.action::TEXT,
                audit_row.%3$I::TEXT,
                audit_row.record_key::TEXT
         FROM public.audit_log AS audit_row
         WHERE ($1 IS NULL OR audit_row.%2$I >=
             (($1::DATE)::TIMESTAMP WITHOUT TIME ZONE
                 AT TIME ZONE ''Asia/Kuala_Lumpur''))
           AND ($2 IS NULL OR audit_row.%2$I <
             ((($2::DATE + 1)::TIMESTAMP WITHOUT TIME ZONE)
                 AT TIME ZONE ''Asia/Kuala_Lumpur''))
           AND ($3 IS NULL OR audit_row.table_name::TEXT = $3)
           AND ($4 IS NULL OR audit_row.action::TEXT = $4)
           AND ($5 IS NULL OR audit_row.%3$I::TEXT = $5)
         ORDER BY audit_row.%2$I DESC, audit_row.%1$I DESC',
        identifier_column,
        timestamp_column,
        actor_column
    )
    USING p_start_date, p_end_date, p_table_name, p_action, p_actor;
END;
$function$;

REVOKE ALL ON FUNCTION public.audit_log_query(
    BIGINT, DATE, DATE, TEXT, TEXT, TEXT
) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.audit_log_query(
    BIGINT, DATE, DATE, TEXT, TEXT, TEXT
) TO service_role;

REVOKE ALL ON TABLE public.audit_log
    FROM PUBLIC, anon, authenticated, service_role;

COMMENT ON FUNCTION public.audit_log_query(
    BIGINT, DATE, DATE, TEXT, TEXT, TEXT
) IS
'Read-only audit-log search. Requires the caller app_user.id and an effective AUDIT_LOG_VIEW right; callable only by service_role. Inclusive date bounds use Asia/Kuala_Lumpur. Returns only the verified audit identifier, timestamp, entity, action, actor, and record key; before/after JSON is intentionally excluded.';
