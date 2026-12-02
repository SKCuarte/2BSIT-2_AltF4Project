REVOKE ALL ON TABLE public.active_customers FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public.active_products FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.active_customers TO authenticated, service_role;
GRANT SELECT ON TABLE public.active_products TO anon, authenticated, service_role;

REVOKE ALL ON TABLE public."CUSTOMER" FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON TABLE public."PRODUCT" FROM PUBLIC, anon, authenticated, service_role;
