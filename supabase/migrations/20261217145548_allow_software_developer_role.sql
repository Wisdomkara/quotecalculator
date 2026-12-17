alter table public.approved_emails
  drop constraint if exists approved_emails_role_check;

alter table public.approved_emails
  add constraint approved_emails_role_check
  check (role in ('owner', 'staff', 'software-developer'));
