-- Add automatic quotation reference numbers (CW/YYYY/NNN), VAT & cover page fields on quotes,
-- and role-restricted (owner & software-developer) RPC functions to manage staff accounts from the app.

create extension if not exists pgcrypto;

-- 1) Extend quotes table with reference number, VAT, and cover page metadata.
alter table public.quotes
  add column if not exists reference_number text not null default '',
  add column if not exists vat_kobo bigint not null default 0 check (vat_kobo >= 0),
  add column if not exists project_title text not null default '',
  add column if not exists address text not null default '',
  add column if not exists quote_date text not null default '',
  add column if not exists prepared_by text not null default '';

create index if not exists quotes_reference_number_idx
  on public.quotes (reference_number)
  where reference_number <> '';

-- 2) Atomic per-year counter table for sequential quote reference numbers (e.g. CW/2026/001).
create table if not exists public.quote_ref_counters (
  year integer primary key,
  last_number integer not null default 0 check (last_number >= 0)
);

alter table public.quote_ref_counters enable row level security;
revoke all on public.quote_ref_counters from public, anon, authenticated;

-- 3) Helper to read the authenticated session's role (returns null when unauthenticated or inactive).
create or replace function public.session_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.role
  from public.user_sessions s
  join public.approved_emails a on a.email = s.email
  where s.token = (select public.request_session_token())
    and s.expires_at > now()
    and a.active = true
  limit 1;
$$;

revoke all on function public.session_role() from public;
grant execute on function public.session_role() to anon, authenticated;

-- 4) Generate the next unique quotation reference number for the given year (CW/YYYY/NNN).
create or replace function public.next_quote_reference(p_year integer default null)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := (select public.session_email());
  v_year integer := coalesce(p_year, extract(year from now())::integer);
  v_next integer;
begin
  if v_email is null then
    raise exception 'Authentication required.';
  end if;

  if v_year < 2000 or v_year > 2100 then
    v_year := extract(year from now())::integer;
  end if;

  insert into public.quote_ref_counters (year, last_number)
  values (v_year, 1)
  on conflict (year) do update
    set last_number = public.quote_ref_counters.last_number + 1
  returning last_number into v_next;

  return 'CW/' || v_year::text || '/' || lpad(v_next::text, 3, '0');
end;
$$;

revoke all on function public.next_quote_reference(integer) from public;
grant execute on function public.next_quote_reference(integer) to anon, authenticated;

-- 5) List approved accounts (owner and software-developer only; never exposes password_hash).
create or replace function public.list_approved_users()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := (select public.session_role());
  v_users jsonb;
begin
  if v_role is null or v_role not in ('owner', 'software-developer') then
    raise exception 'Only owners and software developers can view staff accounts.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'email', u.email,
        'role', u.role,
        'active', u.active,
        'has_password', (u.password_hash is not null),
        'created_at', u.created_at
      )
      order by
        case u.role
          when 'owner' then 1
          when 'software-developer' then 2
          else 3
        end,
        u.created_at desc
    ),
    '[]'::jsonb
  )
  into v_users
  from public.approved_emails u;

  return v_users;
end;
$$;

revoke all on function public.list_approved_users() from public;
grant execute on function public.list_approved_users() to anon, authenticated;

-- 6) Create a staff account with email and password (owner and software-developer only).
create or replace function public.create_staff_user(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_caller_role text := (select public.session_role());
  v_email text := lower(trim(coalesce(p_email, '')));
  v_existing record;
begin
  if v_caller_role is null or v_caller_role not in ('owner', 'software-developer') then
    raise exception 'Only owners and software developers can create staff access.';
  end if;

  if v_email = '' or position('@' in v_email) <= 1 or position('.' in split_part(v_email, '@', 2)) <= 1 then
    raise exception 'Enter a valid email address.';
  end if;

  if p_password is null or length(p_password) < 8 or p_password !~ '[A-Z]' or p_password !~ '[0-9]' then
    raise exception 'Password must be at least 8 characters long and include at least one uppercase letter and one number.';
  end if;

  select email, role, active
  into v_existing
  from public.approved_emails
  where email = v_email
  for update;

  if found then
    if v_existing.role <> 'staff' then
      raise exception 'This email already belongs to an % account and cannot be overwritten here.', v_existing.role;
    end if;
    raise exception 'A staff account with this email already exists. Use Reset Password or Activate instead.';
  end if;

  insert into public.approved_emails (email, role, active, password_hash)
  values (v_email, 'staff', true, crypt(p_password, gen_salt('bf', 10)));

  return jsonb_build_object(
    'email', v_email,
    'role', 'staff',
    'active', true,
    'has_password', true
  );
end;
$$;

revoke all on function public.create_staff_user(text, text) from public;
grant execute on function public.create_staff_user(text, text) to anon, authenticated;

-- 7) Reset a staff member's password and revoke existing sessions (owner and software-developer only).
create or replace function public.reset_staff_password(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_caller_role text := (select public.session_role());
  v_email text := lower(trim(coalesce(p_email, '')));
  v_existing record;
begin
  if v_caller_role is null or v_caller_role not in ('owner', 'software-developer') then
    raise exception 'Only owners and software developers can reset staff passwords.';
  end if;

  if p_password is null or length(p_password) < 8 or p_password !~ '[A-Z]' or p_password !~ '[0-9]' then
    raise exception 'Password must be at least 8 characters long and include at least one uppercase letter and one number.';
  end if;

  select email, role, active
  into v_existing
  from public.approved_emails
  where email = v_email
  for update;

  if not found then
    raise exception 'Account not found.';
  end if;

  if v_existing.role <> 'staff' then
    raise exception 'Only staff passwords can be reset from this panel.';
  end if;

  update public.approved_emails
  set password_hash = crypt(p_password, gen_salt('bf', 10))
  where email = v_email;

  delete from public.user_sessions where email = v_email;

  return jsonb_build_object(
    'email', v_email,
    'role', v_existing.role,
    'active', v_existing.active,
    'has_password', true
  );
end;
$$;

revoke all on function public.reset_staff_password(text, text) from public;
grant execute on function public.reset_staff_password(text, text) to anon, authenticated;

-- 8) Activate or deactivate a staff account and revoke sessions when deactivating (owner and software-developer only).
create or replace function public.set_staff_active(p_email text, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_email text := (select public.session_email());
  v_caller_role text := (select public.session_role());
  v_email text := lower(trim(coalesce(p_email, '')));
  v_existing record;
begin
  if v_caller_role is null or v_caller_role not in ('owner', 'software-developer') then
    raise exception 'Only owners and software developers can manage staff access.';
  end if;

  if v_caller_email is null or v_email = v_caller_email then
    raise exception 'You cannot change the active status of your own account.';
  end if;

  select email, role, active, (password_hash is not null) as has_password
  into v_existing
  from public.approved_emails
  where email = v_email
  for update;

  if not found then
    raise exception 'Account not found.';
  end if;

  if v_existing.role <> 'staff' then
    raise exception 'Only staff accounts can be activated or deactivated from this panel.';
  end if;

  update public.approved_emails
  set active = coalesce(p_active, false)
  where email = v_email;

  if not coalesce(p_active, false) then
    delete from public.user_sessions where email = v_email;
  end if;

  return jsonb_build_object(
    'email', v_email,
    'role', v_existing.role,
    'active', coalesce(p_active, false),
    'has_password', v_existing.has_password
  );
end;
$$;

revoke all on function public.set_staff_active(text, boolean) from public;
grant execute on function public.set_staff_active(text, boolean) to anon, authenticated;
