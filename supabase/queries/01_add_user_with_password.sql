-- Add or update an approved user and set their password (min 8 chars, 1 uppercase letter, 1 number).
-- Roles allowed: 'owner', 'staff', 'software-developer'

insert into public.approved_emails (email, role, password_hash)
values ('user@example.com', 'staff', null)
on conflict (email) do update
  set role = excluded.role,
      active = true,
      password_hash = null;

select public.set_initial_password('user@example.com', 'ChangeMe123');
