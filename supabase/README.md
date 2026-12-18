# Supabase setup

The app uses direct SQL-approved email sign-in (no magic-link emails sent, avoiding Supabase email rate limits). Owner, staff, and software-developer accounts have the same product and quotation permissions. Customers do not sign in.

## Apply the database setup

1. Run `migrations/20261217143303_shared_catalog_and_auth.sql`, `migrations/20261217145548_allow_software_developer_role.sql`, and `migrations/20261218110000_direct_approved_email_access.sql` in order in the project's SQL Editor.
2. Run `seed.sql` once to load the supplied PPR and PVC prices and provisional General product prices. It inserts 839 catalogue variants and does not overwrite existing IDs.
3. In **Authentication → Hooks**, ensure the **Before User Created** hook is disabled (no Auth emails or signup hooks are needed).
4. In Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the web app. `web/env.example` shows the variable names. These are browser-safe values; do not add a secret or service role key to the frontend.

## Manage access with SQL

Run these in the project's SQL Editor. Replace the example addresses with real ones, using lowercase letters.

```sql
insert into public.approved_emails (email, role)
values ('owner@example.com', 'owner')
on conflict (email) do update set role = excluded.role, active = true;

insert into public.approved_emails (email, role)
values ('staff@example.com', 'staff')
on conflict (email) do update set role = excluded.role, active = true;

update public.approved_emails set active = false where email = 'staff@example.com';
```

The app does not expose an account creation or approval screen. An approved person enters their SQL-approved email and enters the workspace immediately without waiting for a magic link. Drafts remain on that device.

Before moving from the previous local-only version, export or preserve any products and quotations already saved in that browser. The old browser storage key is retained as `quotation-maker-preview-v1`; this release does not delete it.
