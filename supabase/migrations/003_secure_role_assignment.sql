-- =============================================================================
-- Migration 003: secure role assignment — force all public sign-ups to student
--
-- Problem: the previous handle_new_user trigger read role from raw_user_meta_data,
-- which is supplied by the client at sign-up. Any user could send role='teacher'
-- in the sign-up metadata and receive teacher privileges.
--
-- Fix: the trigger always assigns role = 'student', regardless of metadata.
-- Teacher accounts must be created by a trusted path (seed script or manual
-- INSERT/UPDATE by a service-role admin), never by the public sign-up flow.
--
-- Existing rows in profiles are NOT affected — this trigger only fires on new
-- auth.users INSERT. Demo accounts already have correct roles in the DB.
--
-- SQL verification (run as service-role in SQL Editor after applying):
--   -- Confirm no student-role user has teacher access:
--   SELECT id, role FROM profiles WHERE role = 'teacher';
--   -- Should list only your known demo/admin teacher accounts.
--
--   -- Confirm the trigger body now hard-codes 'student':
--   SELECT prosrc FROM pg_proc WHERE proname = 'handle_new_user';
--   -- Should contain: 'student' (not raw_user_meta_data->>'role')
-- =============================================================================

create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, role, full_name)
  values (
    new.id,
    'student',   -- always student; teacher role is set by trusted seed/admin only
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
