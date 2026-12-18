# Supabase setup

The app uses email magic links and an SQL-managed email allowlist. Owner, staff, and software-developer accounts have the same product and quotation permissions. Customers do not sign in.

## Apply the database setup

1. Run `migrations/20261217143303_shared_catalog_and_auth.sql`, then `migrations/20261217145548_allow_software_developer_role.sql` in the project's SQL Editor, or apply both in order with the Supabase CLI after linking this repository to the project.
2. Run `seed.sql` once to load the supplied PPR and PVC prices and provisional General product prices. It inserts 839 catalogue variants and does not overwrite existing IDs.
3. In **Authentication → Hooks**, enable the **Before User Created** SQL hook and select `public.restrict_signup_to_approved_emails`. This prevents unlisted emails from creating Auth users. The database policies protect products and quotations even before the hook is enabled.
4. In **Authentication → URL Configuration**, set the deployed app URL as the Site URL and allow `http://localhost:3000` for local development. Magic links must return to an allowed URL.
5. In Vercel, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for the web app. `web/env.example` shows the variable names. These are browser-safe values; do not add a secret or service role key to the frontend.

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

The app does not expose an account creation or approval screen. An approved person enters their email, opens the magic link sent to that address, and then sees the shared catalogue and history. Drafts remain on that device.

Before moving from the previous local-only version, export or preserve any products and quotations already saved in that browser. The old browser storage key is retained as `quotation-maker-preview-v1`; this release does not delete it.
