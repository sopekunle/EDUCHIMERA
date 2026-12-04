-- =============================================================================
-- Migration 004: fix profiles RLS — block self-role promotion
--
-- Problem: profiles_own was FOR ALL USING (id = auth.uid()), which allows any
-- authenticated user to UPDATE their own row including the role column, and to
-- INSERT a new profile row with role='teacher'.
--
-- Fix: replace it with two scoped policies:
--   1. SELECT  — user can read their own row
--   2. UPDATE  — user can update safe fields (e.g. full_name) but role is
--                locked. The WITH CHECK calls current_user_role(), a SECURITY
--                DEFINER function defined in migration 001, which reads the
--                existing role from profiles bypassing RLS — avoiding the
--                infinite recursion (42P17) that a bare subquery would cause.
--
-- No INSERT policy is created for authenticated users. handle_new_user runs
-- SECURITY DEFINER and inserts the profile automatically; a direct authenticated
-- INSERT is blocked by default.
--
-- Existing profiles rows are NOT touched. Demo accounts keep their current roles.
-- The service-role / seed path bypasses RLS and is unaffected.
--
-- =============================================================================
-- Reproducible check — run scripts/check-profiles-rls.mjs AFTER applying this:
--
--   node scripts/check-profiles-rls.mjs
--
-- The script signs in as the demo student (anon key only), then:
--   1. UPDATE profiles SET role = 'teacher'  → must return 0 rows / error
--   2. INSERT INTO profiles ...              → must return error
--   3. UPDATE profiles SET full_name = test  → must succeed; restored immediately
-- =============================================================================

-- Drop the permissive catch-all policy
drop policy if exists "profiles_own" on profiles;

-- 1. Read own profile
create policy "profiles_select_own" on profiles
  for select
  using (id = auth.uid());

-- 2. Update own profile — role is locked via current_user_role() (SECURITY
--    DEFINER, defined in 001_init.sql), which bypasses RLS when reading the
--    existing value and therefore does not cause infinite recursion.
create policy "profiles_update_own" on profiles
  for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = current_user_role()
  );

-- No INSERT policy for authenticated users.
-- handle_new_user (SECURITY DEFINER) handles all inserts.
