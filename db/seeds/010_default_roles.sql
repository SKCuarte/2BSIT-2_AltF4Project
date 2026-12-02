INSERT INTO public.role (name, description)
VALUES
    ('Superadmin', 'All active rights are implicit; no user_permission rows are required.'),
    ('Admin', 'Manages User accounts and rights for eligible User accounts; requires explicit rights.'),
    ('User', 'Receives only explicitly granted permissions.')
ON CONFLICT (name) DO NOTHING;
