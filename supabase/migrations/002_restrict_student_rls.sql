-- =============================================================================
-- Migration 002: restrict student RLS on attempts and attempt_answers
--
-- Problem: the previous FOR ALL policies let students UPDATE their own attempt
-- rows directly, which would allow setting score_pct, status, submitted_at,
-- or is_correct without going through the grading server action.
--
-- Fix: replace FOR ALL with per-operation policies that allow students to
-- CREATE an attempt and INSERT their selected answers, but block all UPDATE
-- and DELETE. Score, correctness, and status are written exclusively by the
-- server using the service-role client (which bypasses RLS).
--
-- To verify after running:
--   As a student-authenticated session:
--     UPDATE attempts SET score_pct = 100 WHERE student_id = auth.uid();
--     → 0 rows affected (no UPDATE policy exists for student role)
--     UPDATE attempt_answers SET is_correct = true WHERE ...;
--     → 0 rows affected (same)
-- =============================================================================

-- ---- attempts ----------------------------------------------------------------

drop policy if exists "attempts_student_own" on attempts;

-- Students may read their own attempts.
create policy "attempts_student_select" on attempts
  for select
  using (student_id = auth.uid());

-- Students may create an attempt only for themselves, only in_progress,
-- and must not pre-set a score or submitted_at.
create policy "attempts_student_insert" on attempts
  for insert
  with check (
    student_id = auth.uid()
    and status = 'in_progress'
    and score_pct is null
    and submitted_at is null
  );

-- No student UPDATE or DELETE policy.
-- Score, status, and submitted_at are written by the service-role client only.


-- ---- attempt_answers ---------------------------------------------------------

drop policy if exists "attempt_answers_student_own" on attempt_answers;

-- Students may read their own answers (attempt belongs to them).
create policy "attempt_answers_student_select" on attempt_answers
  for select
  using (
    exists (
      select 1 from attempts
      where id = attempt_id and student_id = auth.uid()
    )
  );

-- Students may insert their selected answer, but must not pre-set is_correct.
create policy "attempt_answers_student_insert" on attempt_answers
  for insert
  with check (
    exists (
      select 1 from attempts
      where id = attempt_id and student_id = auth.uid()
    )
    and is_correct is null
  );

-- No student UPDATE or DELETE policy.
-- is_correct is written by the service-role client only.

-- ---- attempt_answers teacher policy (restore from 001) -----------------------
-- Migration 001 had attempt_answers_teacher_view; restore it here so teachers
-- can read answers for attempts on their own lessons.
create policy "attempt_answers_teacher_view" on attempt_answers
  for select
  using (
    exists (
      select 1 from attempts at
      join assessments a on a.id = at.assessment_id
      join lessons l on l.id = a.lesson_id
      join classes c on c.id = l.class_id
      where at.id = attempt_id and c.teacher_id = auth.uid()
    )
  );
