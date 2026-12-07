CREATE OR REPLACE VIEW public.active_customers
WITH (security_barrier = true) AS
SELECT
    customer.customer_id,
    customer.customer_name,
    customer.customer_address,
    customer.terms,
    customer.status,
    customer.stamp
FROM public."CUSTOMER" AS customer
WHERE customer.status = 'Active'
  AND (
      auth.role() = 'service_role'
      OR EXISTS (
          SELECT 1
          FROM public.app_user AS account
          JOIN public.role AS account_role
            ON account_role.id = account.role_id
          WHERE account.auth_user_id = auth.uid()
            AND account.status = 'Active'
            AND account.approval_status = 'Approved'
            AND account.is_blocked = FALSE
            AND account_role.status = 'Active'
            AND (
                account_role.name = 'Superadmin'
                OR (
                    account_role.name IN ('Admin', 'User')
                    AND EXISTS (
                        SELECT 1
                        FROM public.v_user_effective_rights AS effective_right
                        WHERE effective_right.user_id = account.id
                          AND effective_right.module_code = 'CUSTOMER'
                          AND effective_right.granted
                    )
                )
            )
      )
  );

COMMENT ON VIEW public.active_customers IS
    'Active customer details for approved, unblocked Admins with implicit active rights, Users with an active Customer-module grant, Superadmins implicitly, and the server-only service_role.';

REVOKE ALL ON TABLE public.active_customers FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.active_products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.active_customers TO authenticated, service_role;
GRANT SELECT ON TABLE public.active_products TO anon, authenticated, service_role;

REVOKE ALL ON TABLE public."CUSTOMER" FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public."PRODUCT" FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public."CUSTOMER", public."PRODUCT" TO service_role;
