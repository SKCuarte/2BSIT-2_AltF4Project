CREATE OR REPLACE VIEW public.v_user_effective_rights AS
SELECT account.id AS user_id,
       account.email AS user_email,
       account.is_blocked,
       module.code AS module_code,
       module.name AS module_name,
       permission_right.code AS right_code,
       CASE
           WHEN account.is_blocked IS DISTINCT FROM FALSE THEN FALSE
           WHEN account.approval_status IS DISTINCT FROM 'Approved' THEN FALSE
           WHEN account_role.name IN ('Admin', 'Superadmin') THEN TRUE
           ELSE COALESCE(user_permission.status = 'Active', FALSE)
       END AS granted,
       account.approval_status
FROM public.app_user AS account
JOIN public.role AS account_role
    ON account_role.id = account.role_id
   AND account_role.status = 'Active'
CROSS JOIN public.module AS module
JOIN public.rights AS permission_right
    ON permission_right.module_id = module.id
   AND permission_right.status = 'Active'
LEFT JOIN public.user_permission AS user_permission
    ON user_permission.user_id = account.id
   AND user_permission.right_id = permission_right.id
WHERE account.status = 'Active'
  AND module.status = 'Active';

COMMENT ON VIEW public.v_user_effective_rights IS
    'Eligible Admins and Superadmins receive active rights implicitly; Users require active explicit grants. Sprint 1 application restrictions separately deny Admin access to unfinished module data.';
COMMENT ON TABLE public.role IS
    'Account role catalogue. Eligible Admins and Superadmins receive active rights implicitly.';
