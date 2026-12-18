-- Reset a user's password so they are prompted to create a new password on next sign-in,
-- and sign them out of all existing devices immediately.

update public.approved_emails
set password_hash = null
where email = 'user@example.com';

delete from public.user_sessions
where email = 'user@example.com';
