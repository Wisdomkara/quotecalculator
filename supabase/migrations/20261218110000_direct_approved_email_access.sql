-- Remove the magic-link Before User Created hook function and allow approved
-- emails in public.approved_emails to sign in directly without sending an email link.
-- After running this SQL in Supabase SQL Editor, also disable
-- Authentication -> Hooks -> Before User Created in the Supabase Dashboard if enabled.

drop function if exists public.restrict_signup_to_approved_emails(jsonb);

alter table public.quotes
  alter column created_by drop not null;

alter table public.quotes
  add column if not exists created_by_email text not null default '';

create or replace function public.request_email()
returns text
language sql
stable
security invoker
set search_path = ''
as $$
  select lower(trim(coalesce(
    nullif((select auth.jwt()->>'email'), ''),
    nullif(
      (coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb)->>'x-approved-email',
      ''
    ),
    ''
  )));
$$;

grant execute on function public.request_email() to anon, authenticated;

grant select on public.approved_emails to anon, authenticated;
grant select, insert, update, delete on public.products to anon, authenticated;
grant select, insert, delete on public.quotes to anon, authenticated;

drop policy if exists "Read own approval" on public.approved_emails;
create policy "Read own approval" on public.approved_emails
  for select to anon, authenticated
  using (email = (select public.request_email()));

drop policy if exists "Approved users read products" on public.products;
create policy "Approved users read products" on public.products
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users add products" on public.products;
create policy "Approved users add products" on public.products
  for insert to anon, authenticated
  with check (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users update products" on public.products;
create policy "Approved users update products" on public.products
  for update to anon, authenticated
  using (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  )
  with check (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users remove products" on public.products;
create policy "Approved users remove products" on public.products
  for delete to anon, authenticated
  using (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users read quotes" on public.quotes;
create policy "Approved users read quotes" on public.quotes
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users add quotes" on public.quotes;
create policy "Approved users add quotes" on public.quotes
  for insert to anon, authenticated
  with check (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );

drop policy if exists "Approved users remove quotes" on public.quotes;
create policy "Approved users remove quotes" on public.quotes
  for delete to anon, authenticated
  using (
    exists (
      select 1 from public.approved_emails
      where email = (select public.request_email()) and active
    )
  );
