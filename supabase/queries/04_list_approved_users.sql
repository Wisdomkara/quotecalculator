-- List all approved users, their roles, active status, and whether a password is set.

select
  email,
  role,
  active,
  (password_hash is not null) as has_password,
  created_at
from public.approved_emails
order by created_at desc;
