-- CI-only lowercase professor schema prerequisite for migrations 028-051.
-- The Price History audit/status functions match verified MAIN definitions.
-- Sample data and destructive table drops are intentionally excluded.
-- app_user and role come from migrations.
-- Sales numbering is a CI fixture prerequisite for migration 049.

BEGIN;

CREATE TABLE public.employee (
    empno VARCHAR(5) NOT NULL PRIMARY KEY,
    lastname VARCHAR(15),
    firstname VARCHAR(15),
    gender CHAR(1) CONSTRAINT gender_ck CHECK (gender IN ('M', 'F')),
    birthdate DATE,
    hiredate DATE,
    sepdate DATE,
    status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Inactive'))
);

CREATE TABLE public.department (
    deptcode VARCHAR(3) NOT NULL,
    deptname VARCHAR(20),
    PRIMARY KEY (deptcode)
);

CREATE TABLE public.job (
    jobcode VARCHAR(5) NOT NULL PRIMARY KEY,
    jobdesc VARCHAR(20),
    status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Inactive'))
);

CREATE TABLE public.jobhistory (
    empno VARCHAR(5) NOT NULL REFERENCES public.employee,
    jobcode VARCHAR(5) NOT NULL REFERENCES public.job,
    effdate DATE NOT NULL,
    salary DECIMAL(10, 2) CONSTRAINT salary_ck CHECK (salary >= 0.0),
    deptcode VARCHAR(4),
    status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Inactive')),
    PRIMARY KEY (empno, jobcode, effdate),
    FOREIGN KEY (deptcode) REFERENCES public.department
);

CREATE TABLE public.customer (
    custno VARCHAR(5) NOT NULL PRIMARY KEY,
    custname VARCHAR(20),
    address VARCHAR(50),
    payterm VARCHAR(3) CONSTRAINT pay_ck
        CHECK (payterm IN ('COD', '30D', '45D')),
    status VARCHAR(8) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Inactive'))
);

CREATE TABLE public.sales (
    transno VARCHAR(8) NOT NULL PRIMARY KEY,
    salesdate DATE,
    custno VARCHAR(5),
    empno VARCHAR(5),
    FOREIGN KEY (custno) REFERENCES public.customer,
    FOREIGN KEY (empno) REFERENCES public.employee
);

CREATE SEQUENCE public.sales_transno_seq
    AS INTEGER
    MINVALUE 1
    MAXVALUE 999999
    START WITH 1
    NO CYCLE;

CREATE FUNCTION public.next_sales_transno()
RETURNS VARCHAR(8)
LANGUAGE SQL
VOLATILE
AS $function$
    SELECT (
        'TR' || pg_catalog.lpad(
            pg_catalog.nextval('public.sales_transno_seq'::pg_catalog.regclass)::TEXT,
            6,
            '0'
        )
    )::VARCHAR(8)
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.next_sales_transno()
    FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE public.product (
    prodcode VARCHAR(6) NOT NULL PRIMARY KEY,
    description VARCHAR(30),
    unit VARCHAR(3) CONSTRAINT unit_ck
        CHECK (unit IN ('pc', 'ea', 'mtr', 'pkg', 'ltr'))
);

CREATE TABLE public.salesdetail (
    transno VARCHAR(8) NOT NULL REFERENCES public.sales,
    prodcode VARCHAR(6) NOT NULL REFERENCES public.product,
    quantity DECIMAL(10, 2) CONSTRAINT quantity_ck CHECK (quantity >= 0.0),
    PRIMARY KEY (transno, prodcode)
);

CREATE TABLE public.payment (
    orno VARCHAR(8) NOT NULL PRIMARY KEY,
    paydate DATE,
    amount DECIMAL(10, 2),
    transno VARCHAR(8) REFERENCES public.sales
);

CREATE TABLE public.pricehist (
    effdate DATE NOT NULL,
    prodcode VARCHAR(6) NOT NULL REFERENCES public.product,
    unitprice DECIMAL(10, 2) CONSTRAINT unitp_ck CHECK (unitprice > 0),
    status VARCHAR(8) NOT NULL DEFAULT 'Active',
    CONSTRAINT pricehist_status_check
        CHECK (status IN ('Active', 'Inactive')),
    PRIMARY KEY (effdate, prodcode)
);

CREATE TABLE public.audit_log (
    audit_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    table_name VARCHAR(30) NOT NULL,
    action VARCHAR(7) NOT NULL
        CHECK (action IN ('ADD', 'EDIT', 'DELETE', 'RESTORE')),
    record_key VARCHAR(60),
    old_values JSONB,
    new_values JSONB,
    action_by VARCHAR(50) NOT NULL,
    action_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.audit_user()
RETURNS TEXT
LANGUAGE sql
STABLE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path = pg_catalog
AS $function$
SELECT COALESCE(
    NULLIF(current_setting('app.username', true), ''),
    NULLIF(current_setting('app.current_user', true), ''),
    session_user::TEXT
)
$function$;

CREATE OR REPLACE FUNCTION public.audit_stamp(p_action TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path = pg_catalog
AS $function$
SELECT p_action || ' ' || public.audit_user() || ' ' ||
       to_char(now() AT TIME ZONE 'Asia/Manila', 'YYYY-MM-DD HH12:MI AM')
$function$;

CREATE OR REPLACE FUNCTION public.trg_set_stamp()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path = pg_catalog, public
AS $function$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.stamp := public.audit_stamp('ADD');
    ELSIF (to_jsonb(OLD) - 'stamp') = (to_jsonb(NEW) - 'stamp') THEN
        NEW.stamp := OLD.stamp;
    ELSIF NOT OLD.is_deleted AND NEW.is_deleted THEN
        NEW.stamp := public.audit_stamp('DELETE');
    ELSIF OLD.is_deleted AND NOT NEW.is_deleted THEN
        NEW.stamp := public.audit_stamp('RESTORE');
    ELSE
        NEW.stamp := public.audit_stamp('EDIT');
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path = pg_catalog, public
AS $function$
DECLARE
    v_action TEXT;
    v_key TEXT;
BEGIN
    SELECT string_agg(to_jsonb(NEW) ->> k, '|' ORDER BY ord)
    INTO v_key
    FROM unnest(TG_ARGV) WITH ORDINALITY AS t(k, ord);

    IF TG_OP = 'INSERT' THEN
        INSERT INTO public.audit_log
            (table_name, action, record_key, old_values, new_values, action_by)
        VALUES
            (TG_TABLE_NAME, 'ADD', v_key, NULL, to_jsonb(NEW), public.audit_user());
    ELSE
        IF (to_jsonb(OLD) - 'stamp') = (to_jsonb(NEW) - 'stamp') THEN
            RETURN NULL;
        END IF;
        v_action := CASE
            WHEN NOT OLD.is_deleted AND NEW.is_deleted THEN 'DELETE'
            WHEN OLD.is_deleted AND NOT NEW.is_deleted THEN 'RESTORE'
            ELSE 'EDIT'
        END;
        INSERT INTO public.audit_log
            (table_name, action, record_key, old_values, new_values, action_by)
        VALUES
            (TG_TABLE_NAME, v_action, v_key, to_jsonb(OLD), to_jsonb(NEW), public.audit_user());
    END IF;
    RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_sync_hopedb_status()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path = pg_catalog, public
AS $function$
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.status := CASE WHEN NEW.is_deleted THEN 'Inactive' ELSE 'Active' END;
    ELSE
        IF NEW.status IS DISTINCT FROM OLD.status THEN
            NEW.is_deleted := NEW.status = 'Inactive';
        ELSIF NEW.is_deleted IS DISTINCT FROM OLD.is_deleted THEN
            NEW.status := CASE WHEN NEW.is_deleted THEN 'Inactive' ELSE 'Active' END;
        END IF;
    END IF;
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_block_hard_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
    RAISE EXCEPTION
        'Hard delete/truncate not allowed on %. Use UPDATE ... SET is_deleted = true.',
        TG_TABLE_NAME;
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_protect_audit_log()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $function$
BEGIN
    RAISE EXCEPTION 'audit_log is append-only.';
END;
$function$;

CREATE OR REPLACE FUNCTION public.trg_check_children()
RETURNS TRIGGER
LANGUAGE plpgsql
VOLATILE
PARALLEL UNSAFE
NOT LEAKPROOF
CALLED ON NULL INPUT
SECURITY INVOKER
COST 100
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
    v_n INTEGER := 0;
BEGIN
    IF NOT (NEW.is_deleted AND NOT OLD.is_deleted) THEN
        RETURN NEW;
    END IF;

    CASE TG_TABLE_NAME
        WHEN 'employee' THEN
            SELECT COUNT(*) INTO v_n
            FROM (
                SELECT 1 FROM public.jobhistory
                WHERE empno = OLD.empno AND NOT is_deleted
                UNION ALL
                SELECT 1 FROM public.sales
                WHERE empno = OLD.empno AND NOT is_deleted
            ) c;
        WHEN 'department' THEN
            SELECT COUNT(*) INTO v_n
            FROM public.jobhistory
            WHERE deptcode = OLD.deptcode AND NOT is_deleted;
        WHEN 'job' THEN
            SELECT COUNT(*) INTO v_n
            FROM public.jobhistory
            WHERE jobcode = OLD.jobcode AND NOT is_deleted;

        WHEN 'customer' THEN
            NULL;

        WHEN 'sales' THEN
            SELECT COUNT(*) INTO v_n
            FROM (
                SELECT 1 FROM public.salesdetail
                WHERE transno = OLD.transno AND NOT is_deleted
                UNION ALL
                SELECT 1 FROM public.payment
                WHERE transno = OLD.transno AND NOT is_deleted
            ) c;

        WHEN 'product' THEN
            NULL;

        ELSE
            NULL;
    END CASE;

    IF v_n > 0 THEN
        RAISE EXCEPTION
            'Cannot delete % row: % active related record(s) still exist.',
            TG_TABLE_NAME, v_n;
    END IF;
    RETURN NEW;
END;
$function$;

DO $ci_professor_schema$
DECLARE
    table_definition RECORD;
    trigger_arguments TEXT;
BEGIN
    FOR table_definition IN
        SELECT *
        FROM (VALUES
            ('employee', 'empno'),
            ('department', 'deptcode'),
            ('job', 'jobcode'),
            ('jobhistory', 'empno,jobcode,effdate'),
            ('customer', 'custno'),
            ('sales', 'transno'),
            ('salesdetail', 'transno,prodcode'),
            ('product', 'prodcode'),
            ('payment', 'orno'),
            ('pricehist', 'effdate,prodcode')
        ) AS professor_tables(table_name, key_columns)
    LOOP
        EXECUTE format(
            'ALTER TABLE public.%I
             ADD COLUMN is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
             ADD COLUMN stamp VARCHAR(60)',
            table_definition.table_name
        );

        SELECT string_agg(quote_literal(key_column), ',')
        INTO trigger_arguments
        FROM unnest(string_to_array(table_definition.key_columns, ','))
            AS key_columns(key_column);

        EXECUTE format(
            'CREATE TRIGGER %I BEFORE UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.trg_check_children()',
            table_definition.table_name || '_bu_check',
            table_definition.table_name
        );
        EXECUTE format(
            'CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.trg_set_stamp()',
            table_definition.table_name || '_biu_stamp',
            table_definition.table_name
        );
        EXECUTE format(
            'CREATE TRIGGER %I BEFORE DELETE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.trg_block_hard_delete()',
            table_definition.table_name || '_bd_block',
            table_definition.table_name
        );
        EXECUTE format(
            'CREATE TRIGGER %I BEFORE TRUNCATE ON public.%I
             FOR EACH STATEMENT EXECUTE FUNCTION public.trg_block_hard_delete()',
            table_definition.table_name || '_bt_block',
            table_definition.table_name
        );
        EXECUTE format(
            'CREATE TRIGGER %I AFTER INSERT OR UPDATE ON public.%I
             FOR EACH ROW EXECUTE FUNCTION public.trg_audit_log(%s)',
            table_definition.table_name || '_aiu_audit',
            table_definition.table_name,
            trigger_arguments
        );
        EXECUTE format(
            'CREATE VIEW public.%I AS
             SELECT * FROM public.%I WHERE NOT is_deleted',
            table_definition.table_name || '_active',
            table_definition.table_name
        );
    END LOOP;
END;
$ci_professor_schema$;

CREATE TRIGGER pricehist_biu_sync_status
    BEFORE INSERT OR UPDATE ON public.pricehist
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_hopedb_status();

CREATE TRIGGER job_biu_sync_status
    BEFORE INSERT OR UPDATE ON public.job
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_hopedb_status();

CREATE TRIGGER jobhistory_biu_sync_status
    BEFORE INSERT OR UPDATE ON public.jobhistory
    FOR EACH ROW EXECUTE FUNCTION public.trg_sync_hopedb_status();

CREATE TRIGGER audit_log_protect_row
    BEFORE UPDATE OR DELETE ON public.audit_log
    FOR EACH ROW EXECUTE FUNCTION public.trg_protect_audit_log();

CREATE TRIGGER audit_log_protect_truncate
    BEFORE TRUNCATE ON public.audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION public.trg_protect_audit_log();

COMMIT;
