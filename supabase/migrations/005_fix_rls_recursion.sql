-- =============================================================================
-- Migration 005: fix RLS mutual recursion between classes and enrollments
--
-- Problem: two policies form a cycle (42P17) on every authenticated query:
--
--   classes_student_enrolled  USING (EXISTS (SELECT 1 FROM enrollments ...))
--        ↓ triggers RLS on enrollments
--   enrollments_teacher       USING (EXISTS (SELECT 1 FROM classes ...))
--        ↓ triggers RLS on classes
--   classes_student_enrolled  → ∞
--
-- Fix: replace both recursive USING clauses with SECURITY DEFINER helpers that
-- read the target table bypassing RLS, breaking the cycle.  The same pattern
-- is used by current_user_role() in migration 001.
--
-- Hardening applied to both helpers:
--   • SET search_path = ''           — prevents search_path injection attacks
--   • Schema-qualified table refs    — public.enrollments / public.classes
--   • REVOKE/GRANT EXECUTE           — only 'authenticated' role may call them
--
-- Access rules unchanged:
--   • Students see only classes they are enrolled in.
--   • Teachers see enrollments for their own classes.
--
-- Recursion audit — policies on other tables that JOIN classes or enrollments:
--   lessons_student_published, lesson_files_student, source_chunks_student,
--   assessments_student, questions_student — all JOIN enrollments against
--   e.student_id = auth.uid() directly, which triggers enrollments_student_own
--   (reads only student_id = auth.uid(), no cross-reference to classes → safe).
--   Teacher-side policies JOIN classes against teacher_id = auth.uid() directly,
--   which triggers classes_teacher_own (reads only teacher_id = auth.uid(), no
--   cross-reference to enrollments → safe).
--   No new cycle is introduced.
--
-- =============================================================================
-- Verification after applying (run as student-authenticated session):
--   SELECT * FROM public.classes;
--   → returns "SS1 Biology — Set A" (student is enrolled)
--   SELECT * FROM public.enrollments;
--   → returns 1 row (enrollments_student_own)
--   SELECT * FROM public.lessons WHERE status = 'published';
--   → returns "Photosynthesis in Plants"
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper 1: returns the class IDs the current user is enrolled in as uuid[].
--
-- Returns uuid[] (not SETOF uuid) so the policy can use = ANY(expr) directly
-- without wrapping in ARRAY().  An empty array is returned when not enrolled.
-- ---------------------------------------------------------------------------
create or replace function public.get_student_class_ids()
returns uuid[]
language sql
security definer
stable
set search_path = ''
as $$
  select coalesce(
    array_agg(e.class_id),
    '{}'::uuid[]
  )
  from public.enrollments e
  where e.student_id = auth.uid()
$$;

-- Restrict execution: revoke from PUBLIC, grant only to authenticated role
revoke execute on function public.get_student_class_ids() from public;
grant  execute on function public.get_student_class_ids() to authenticated;

-- ---------------------------------------------------------------------------
-- Helper 2: returns true when auth.uid() is the teacher of p_class_id.
-- ---------------------------------------------------------------------------
create or replace function public.teacher_owns_class(p_class_id uuid)
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.classes c
    where c.id = p_class_id
      and c.teacher_id = auth.uid()
  )
$$;

revoke execute on function public.teacher_owns_class(uuid) from public;
grant  execute on function public.teacher_owns_class(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Replace the two recursive policies
-- ---------------------------------------------------------------------------

-- classes: student sees only classes they are enrolled in
drop policy if exists "classes_student_enrolled" on public.classes;
create policy "classes_student_enrolled" on public.classes
  for select
  using (id = any(public.get_student_class_ids()));

-- enrollments: teacher sees enrollments for their own classes only
drop policy if exists "enrollments_teacher" on public.enrollments;
create policy "enrollments_teacher" on public.enrollments
  for select
  using (public.teacher_owns_class(class_id));
