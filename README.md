# Quotation Maker

A private web app for approved business users to build product quotations in Nigerian naira, save them, and share branded PDFs with customers. The product reference is the supplied `Quotation_Maker_Complete.pdf`.

## Confirmed decisions

- Currency: Nigerian naira (₦).
- Multiple approved owner and staff accounts may exist.
- Owner and staff accounts have the same capabilities, including product management.
- Customers do not sign in.
- Product selection starts with Pipes, Fittings, or General. Pipes and Fittings then offer PPR, PVC, Threaded, Gumming, and Clipping as types, followed by company, size, product name for fittings, and quantity. PVC Top-Choice (both pipes and fittings) adds a Long or Short choice after company. The matching stored unit price appears automatically and quantity updates the amount.
- Quotations have no discount or VAT.
- Labour, service, carriage, or other charges may be added manually. When none are added, the total is the sum of product category totals.
- Products without a listed manufacturer use `Unspecified` as the company choice.

## Current state

`web/` contains a mobile-first app, built with Next.js, TypeScript, and Tailwind CSS. The opening screen has two primary actions: **Make a quote** and **Add New Product**. Both paths start with Pipes, Fittings, or General; Pipes and Fittings then show PPR, PVC, Threaded, Gumming, and Clipping directly. In the quote builder, PPR, Threaded, Gumming, and Clipping offer Sanica, Formul, and China; PVC offers Top-Choice, Nigeria, and Foreign. Selecting Top-Choice on PVC pipes or fittings asks for Long or Short. The workbook supplies Top-Choice Long, Top-Choice Short, and Foreign PVC pipe prices, plus Nigeria and Foreign PVC fitting prices. Separate Nigeria pipe and Top-Choice Long/Short fitting prices were added as editable **Provisional** estimates because the workbook lacks those columns. Existing options are selectable, and type, size, and product names can be entered. The product wizard checks for an existing product, shows its prices, and updates that product instead of making a duplicate. At least one price is required. The product catalogue can also be browsed and products removed. The quote builder displays item, category, and grand totals. On wider screens the calculation stays beside the form; on phones the total stays above the three bottom tabs.

The supplied `Plumbing_Price_List.xlsx` is imported as the initial catalogue. Its repeated rows are deduplicated. At the user's request, workbook placeholder figures and starting estimates for missing rows are available as **Provisional** prices so every initial product can be quoted and edited later. The `scripts/import_price_list.py` script regenerates `web/src/data/price-list.json` from that workbook, `web/src/data/general-prices.json` holds provisional General prices, and `scripts/generate_seed_sql.mjs` generates `supabase/seed.sql` (839 variants across PPR, PVC, and General). Existing shared catalogues receive these provisional prices automatically on sign-in, without replacing prices already entered by staff. Prices from the older example images are no longer the initial catalogue.

### Supabase & authentication (SQL-approved email + password)

- **Tables & RLS in Supabase (`supabase/migrations/`):**
  - `public.approved_emails` — SQL-managed allowlist supporting `'owner'`, `'staff'`, and `'software-developer'` roles with bcrypt-hashed passwords (`password_hash`).
  - `public.user_sessions` — 30-day opaque session tokens issued after password verification (locked down from direct API reads).
  - `public.products` — Shared product catalogue across PPR, PVC, General, and custom categories with soft-delete (`removed_at`) and active identity uniqueness index. Seeded via `supabase/seed.sql` (839 rows for a new installation).
  - `public.quotes` — Shared quotation history storing customer details, line-item/price snapshots (`items` JSONB), and additional charges (`charges` JSONB).
  - `20261218111000_approved_email_password_auth.sql` — Drops `public.restrict_signup_to_approved_emails`, adds bcrypt password verification (enforcing 8+ chars, 1 uppercase letter, and 1 number) + `x-session-token` RLS policies with zero email links sent.
- **Frontend connected (`web/src/lib/supabase.ts`, `web/src/lib/shared-data.ts`, `web/src/app/sign-in.tsx`, `web/src/app/page.tsx`):**
  - Sign-in screen verifies SQL-approved emails with password (prompting first-time password creation when an email is newly added via SQL)—no email link is sent and Supabase email rate limits are never triggered.
  - Products and saved quotations sync directly with Supabase across devices; in-progress quote drafts remain stored locally per device/user (`quotation-maker-draft-<userId>`).
  - Direct in-app Excel upload (`web/src/lib/excel-import.ts`) parses `.xlsx`, `.xls`, and `.csv` workbooks (supporting both standard headings `Category · Section · Type · Size · Name · Company · Price · Status · Note` and multi-brand price columns), shows a review before saving, preserves existing prices when imported prices are blank, and provides a downloadable `.xlsx` template.
  - See `supabase/README.md` for SQL commands to add/deactivate approved emails and deployment setup.

`output/pdf/sample-quotation-letterhead.pdf` (and `web/public/sample-quotation-letterhead.pdf`) is a rendered example using the Crystal Water Engineering Services Ltd letterhead (`web/public/letterhead-template.pdf`). Unit prices and amounts are centered in aligned columns inside the letterhead's safe area.

Run it locally with:

```powershell
cd web
npm install
npm run dev
```

Copy `web/env.example` to `web/.env.local` with your Supabase URL and publishable key, then open http://localhost:3000.

## Build sequence

1. ~~Review the phone screen and sample PDF layout.~~ (Done)
2. ~~Add Supabase project, schema migrations, account approval allowlist, seed catalogue, and Row Level Security.~~ (Done — private storage for final letterhead/signature still pending final assets)
3. Add validated Excel preview/import and product edit audit log (optional `product_audit_logs` table).
4. Add server-side quotation total verification if needed (saved quotations and price snapshots are already live in `public.quotes`).
5. Confirm the final company letterhead PDF and signature file (stored in private Supabase Storage), then add phone sharing and download fallback.
6. Add monitoring, backup/restore practice, accessibility checks, security review, and production Vercel environment setup.

## Progress log (continue from here)

- **Done (2026-12-17):**
  - Created and applied Supabase schema (`approved_emails`, `products`, `quotes`, RLS policies, and `restrict_signup_to_approved_emails` hook function).
  - Generated and verified the initial `supabase/seed.sql` (428 unique product variants) and seeded the Supabase project; subsequent provisional prices are backfilled on sign-in.
  - Expanded `approved_emails.role` constraint and app types to allow `'owner'`, `'staff'`, and `'software-developer'`, and added the initial developer email in Supabase.
  - Configured Supabase Auth URL Configuration with the Vercel URL.
  - Wired Next.js frontend to Supabase Auth and shared `products` / `quotes` tables (`npm run lint` and `npm run build` passing).
  - Wired in-app Excel upload (`.xlsx`, `.xls`, `.csv`) directly to Supabase `public.products` with downloadable Excel template and graceful handling of missing headings.
  - Replaced the sample letterhead with the official Crystal Water Engineering Services Ltd letterhead (`web/public/letterhead-template.pdf`), aligned the PDF layout in `web/src/lib/quote-pdf.ts`, and regenerated `sample-quotation-letterhead.pdf`.
  - Redesigned the web UI (`globals.css`, `page.tsx`, `sign-in.tsx`, `product-wizard.tsx`) in the Crystal Water Brand-Matched Architectural theme (alabaster canvas, royal cobalt, signature cobalt/orange-red double rule, orange-red active page highlights, animated glassmorphism sidebar drawer, floating cobalt mobile total pill, and smooth scroll/click transitions).
  - Configured full PWA installability (`manifest.ts`, 192/512/180px PNG icons in `web/public/icons/`, iOS/viewport metadata in `layout.tsx`, `quotation-maker-v3` service worker in `sw.js`, and in-app `InstallAppButton` for Android, desktop, and iOS).
  - Added `supabase/.temp/` to `.gitignore`.
  - Configured `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (as **Config** env vars) in Vercel and redeployed to connect the live deployment to Supabase.
  - Verified session persistence (`persistSession: true`, `autoRefreshToken: true` in `web/src/lib/supabase.ts`) so approved devices stay signed in across reloads.
  - The quote builder now selects the first available company price automatically, shows company prices directly, and recalculates the amount when quantity changes.
- **Next steps to continue later:**
  1. Investigate and fix the error noticed during live testing, plus improve the **Brand & Price** selector in `web/src/app/page.tsx`:
     - Auto-select the price when a chosen product + size has only one priced option.
     - Show `Brand — ₦Price` inside the dropdown when multiple brands exist (`Formul`, `Sanica`, `China`, `Foreign`, `Nigeria`, etc.).
     - Show a clear *"No price set yet (add in Products)"* message when the selected item has only `Unpriced` rows instead of an empty *"Select a price"* dropdown.
  2. Confirm the **Before User Created** hook (`public.restrict_signup_to_approved_emails`) is enabled in Supabase **Authentication → Hooks**.
  3. Finish end-to-end testing on the Vercel URL (verify catalogue backfill, Excel upload, product editing, and quotation PDF generation).
  4. Replace provisional prices with confirmed values and add real owner/staff emails to `public.approved_emails`.
  5. When ready, supply the company signature image if you want it added to the bottom of generated PDFs.

## Inputs still needed

- Confirmation that the current letterhead is final, and a signature file if one should appear on PDFs.
- Replace provisional product prices with confirmed amounts before relying on them for a customer quotation. The supplied workbook explicitly marks some prices as random placeholders.
- Additional approved account email addresses, added through Supabase SQL.

The assets and credentials are intentionally absent from the repository.

