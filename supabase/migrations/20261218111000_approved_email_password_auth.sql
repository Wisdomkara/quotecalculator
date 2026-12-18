-- Add bcrypt-hashed password authentication + opaque session tokens for SQL-approved emails.
-- Removes the magic-link hook completely so zero emails are sent and email rate limits never happen.
-- Password policy enforced in Postgres: minimum 8 characters, at least 1 uppercase letter, and at least 1 number.

create extension if not exists pgcrypto;

drop function if exists public.restrict_signup_to_approved_emails(jsonb);

alter table public.approved_emails
  add column if not exists password_hash text;

alter table public.quotes
  alter column created_by drop not null;

alter table public.quotes
  add column if not exists created_by_email text not null default '';

create table if not exists public.user_sessions (
  token text primary key,
  email text not null references public.approved_emails (email) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists user_sessions_email_idx on public.user_sessions (email);

alter table public.user_sessions enable row level security;

-- Lock down direct table access to approved_emails (contains password_hash) and user_sessions (contains tokens).
revoke all on public.approved_emails, public.user_sessions from public, anon, authenticated;

-- Re-grant products and quotes to anon & authenticated; RLS below enforces valid active session tokens.
grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert, delete on public.quotes to anon, authenticated;

drop policy if exists "Read own approval" on public.approved_emails;

create or replace function public.request_session_token()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select nullif(
    trim(coalesce(
      (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb)->>'x-session-token',
      ''
    )),
    ''
  );
$$;

grant execute on function public.request_session_token() to anon, authenticated;

create or replace function public.session_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select s.email
  from public.user_sessions s
  join public.approved_emails a on a.email = s.email
  where s.token = (select public.request_session_token())
    and s.expires_at > now()
    and a.active = true
  limit 1;
$$;

revoke all on function public.session_email() from public;
grant execute on function public.session_email() to anon, authenticated;

-- 1) Check whether an email is approved in SQL and already has a password set.
create or replace function public.check_approved_email(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row record;
begin
  select email, role, active, (password_hash is not null) as has_password
  into v_row
  from public.approved_emails
  where email = v_email;

  if not found or not v_row.active then
    return jsonb_build_object('approved', false, 'has_password', false, 'role', null);
  end if;

  return jsonb_build_object(
    'approved', true,
    'has_password', v_row.has_password,
    'role', v_row.role
  );
end;
$$;

revoke all on function public.check_approved_email(text) from public;
grant execute on function public.check_approved_email(text) to anon, authenticated;

-- 2) Set initial password for a newly SQL-approved email (only works when password_hash is NULL).
create or replace function public.set_initial_password(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row record;
  v_token text;
begin
  if p_password is null or length(p_password) < 8 or p_password !~ '[A-Z]' or p_password !~ '[0-9]' then
    raise exception 'Password must be at least 8 characters long and include at least one uppercase letter and one number.';
  end if;

  select email, role, active, password_hash
  into v_row
  from public.approved_emails
  where email = v_email
  for update;

  if not found or not v_row.active then
    raise exception 'This email is not on the approved list in Supabase SQL.';
  end if;

  if v_row.password_hash is not null then
    raise exception 'A password is already set for this email. Please sign in with your password.';
  end if;

  update public.approved_emails
  set password_hash = crypt(p_password, gen_salt('bf', 10))
  where email = v_email;

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.user_sessions (token, email, expires_at)
  values (v_token, v_email, now() + interval '30 days');

  return jsonb_build_object('token', v_token, 'email', v_email, 'role', v_row.role);
end;
$$;

revoke all on function public.set_initial_password(text, text) from public;
grant execute on function public.set_initial_password(text, text) to anon, authenticated;

-- 3) Verify email + password and issue a 30-day session token.
create or replace function public.sign_in_with_password(p_email text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_row record;
  v_token text;
begin
  select email, role, active, password_hash
  into v_row
  from public.approved_emails
  where email = v_email;

  if not found or not v_row.active then
    raise exception 'Invalid email or password.';
  end if;

  if v_row.password_hash is null then
    raise exception 'No password set yet for this email. Please create a password first.';
  end if;

  if v_row.password_hash <> crypt(coalesce(p_password, ''), v_row.password_hash) then
    raise exception 'Invalid email or password.';
  end if;

  delete from public.user_sessions where expires_at <= now();

  v_token := encode(gen_random_bytes(32), 'hex');
  insert into public.user_sessions (token, email, expires_at)
  values (v_token, v_email, now() + interval '30 days');

  return jsonb_build_object('token', v_token, 'email', v_email, 'role', v_row.role);
end;
$$;

revoke all on function public.sign_in_with_password(text, text) from public;
grant execute on function public.sign_in_with_password(text, text) to anon, authenticated;

-- 4) Read current authenticated session from the x-session-token header.
create or replace function public.get_current_session()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  select a.email, a.role
  into v_row
  from public.user_sessions s
  join public.approved_emails a on a.email = s.email
  where s.token = (select public.request_session_token())
    and s.expires_at > now()
    and a.active = true
  limit 1;

  if not found then
    return null;
  end if;

  return jsonb_build_object('email', v_row.email, 'role', v_row.role);
end;
$$;

revoke all on function public.get_current_session() from public;
grant execute on function public.get_current_session() to anon, authenticated;

-- 5) Revoke current session token on sign-out.
create or replace function public.sign_out_session()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.user_sessions
  where token = (select public.request_session_token());
end;
$$;

revoke all on function public.sign_out_session() from public;
grant execute on function public.sign_out_session() to anon, authenticated;

-- Update RLS policies on products and quotes to require an active authenticated session token.
drop policy if exists "Approved users read products" on public.products;
create policy "Approved users read products" on public.products
  for select to anon, authenticated
  using ((select public.session_email()) is not null);

drop policy if exists "Approved users add products" on public.products;
create policy "Approved users add products" on public.products
  for insert to anon, authenticated
  with check ((select public.session_email()) is not null);

drop policy if exists "Approved users update products" on public.products;
create policy "Approved users update products" on public.products
  for update to anon, authenticated
  using ((select public.session_email()) is not null)
  with check ((select public.session_email()) is not null);

drop policy if exists "Approved users remove products" on public.products;
create policy "Approved users remove products" on public.products
  for delete to anon, authenticated
  using ((select public.session_email()) is not null);

drop policy if exists "Approved users read quotes" on public.quotes;
create policy "Approved users read quotes" on public.quotes
  for select to anon, authenticated
  using ((select public.session_email()) is not null);

drop policy if exists "Approved users add quotes" on public.quotes;
create policy "Approved users add quotes" on public.quotes
  for insert to anon, authenticated
  with check ((select public.session_email()) is not null);

drop policy if exists "Approved users remove quotes" on public.quotes;
create policy "Approved users remove quotes" on public.quotes
  for delete to anon, authenticated
  using ((select public.session_email()) is not null);
