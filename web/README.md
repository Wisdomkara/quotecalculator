# Quotation Maker web app

This directory contains the Next.js app. See the [project README](../README.md) for requirements, decisions, current scope, and setup.

```powershell
npm install
npm run dev
```

Approved users sign in with an email magic link. Products and saved quotations are shared through Supabase; unfinished drafts stay in this device's browser storage. Set the variables in `env.example` in `.env.local` before starting locally. See [Supabase setup](../supabase/README.md) for database setup and account approval.
