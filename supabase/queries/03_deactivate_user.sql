-- Deactivate an approved user and immediately end all their active sessions.

update public.approved_emails
set active = false
where email = 'user@example.com';

delete from public.user_sessions
where email = 'user@example.com';
