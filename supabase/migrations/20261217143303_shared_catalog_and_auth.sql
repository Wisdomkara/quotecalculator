-- Shared catalogue and quotation history for approved business accounts.
-- Add an address before the person signs in:
-- insert into public.approved_emails (email, role) values ('owner@example.com', 'owner');

create table if not exists public.approved_emails (
  email text primary key check (email = lower(trim(email)) and position('@' in email) > 1),
  role text not null check (role in ('owner', 'staff')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id text primary key,
  category text not null check (category in ('PPR', 'PVC', 'General')),
  section text not null default '' check (section in ('', 'Pipes', 'Fittings')),
  type text not null,
  size text not null,
  name text not null,
  company text not null,
  price_kobo bigint not null check (price_kobo >= 0),
  status text not null default '',
  note text not null default '',
  removed_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint product_path check (
    (category = 'General' and section = '') or
    (category in ('PPR', 'PVC') and section in ('Pipes', 'Fittings'))
  )
);

create unique index if not exists products_active_identity
  on public.products (lower(category), lower(section), lower(type), lower(size), lower(name), lower(company))
  where removed_at is null;

create table if not exists public.quotes (
  id uuid primary key,
  customer text not null check (length(trim(customer)) > 0),
  contact text not null default '',
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  charges jsonb not null default '[]'::jsonb check (jsonb_typeof(charges) = 'array'),
  saved_at timestamptz not null default now(),
  created_by uuid not null default auth.uid() references auth.users (id)
);

create index if not exists quotes_saved_at_idx on public.quotes (saved_at desc);

alter table public.approved_emails enable row level security;
alter table public.products enable row level security;
alter table public.quotes enable row level security;

revoke all on public.approved_emails, public.products, public.quotes from anon, authenticated;
grant select on public.approved_emails to authenticated;
grant select, insert, update, delete on public.products to authenticated;
grant select, insert, delete on public.quotes to authenticated;

create policy "Read own approval" on public.approved_emails for select to authenticated
  using (email = lower((select auth.jwt()->>'email')));

create policy "Approved users read products" on public.products for select to authenticated
  using (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));
create policy "Approved users add products" on public.products for insert to authenticated
  with check (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));
create policy "Approved users update products" on public.products for update to authenticated
  using (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active))
  with check (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));
create policy "Approved users remove products" on public.products for delete to authenticated
  using (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));

create policy "Approved users read quotes" on public.quotes for select to authenticated
  using (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));
create policy "Approved users add quotes" on public.quotes for insert to authenticated
  with check (
    created_by = (select auth.uid()) and
    exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active)
  );
create policy "Approved users remove quotes" on public.quotes for delete to authenticated
  using (exists (select 1 from public.approved_emails where email = lower((select auth.jwt()->>'email')) and active));

-- Set this as the Before User Created SQL hook in Authentication > Hooks.
-- RLS above protects data even if the hook has not yet been enabled.
create or replace function public.restrict_signup_to_approved_emails(event jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.approved_emails
    where email = lower(event->'user'->>'email') and active
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'message', 'This email has not been approved for this app.',
    'http_code', 403
  ));
end;
$$;
revoke all on function public.restrict_signup_to_approved_emails(jsonb) from public, anon, authenticated;
grant execute on function public.restrict_signup_to_approved_emails(jsonb) to supabase_auth_admin;
