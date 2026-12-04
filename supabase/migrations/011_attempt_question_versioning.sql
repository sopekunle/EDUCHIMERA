-- Migration 011: Attempt-to-question version locking
--
-- Purpose: Bind each attempt to the exact question set it started with,
-- so that:
-- 1. Mid-attempt replacement doesn't switch the student to a new quiz
-- 2. Results display the correct denominator and question text from the
--    attempt's snapshot, not whatever questions are currently active
-- 3. Expired attempts with no answers still show their original questions
--
-- Security model:
-- - Students can READ their own attempt's snapshot (RLS policy)
-- - Students CANNOT directly INSERT into attempt_questions
-- - Snapshot writes go through start_attempt_with_snapshot() SECURITY DEFINER RPC
--   which enforces: attempt ownership, question-to-assessment membership,
--   is_current=true at time of start, enrollment check, published lesson, and
--   immutability (insert ignored if snapshot exists)

-- ============================================================
-- ATTEMPT_QUESTIONS: snapshot the question set for each attempt
-- ============================================================
create table if not exists public.attempt_questions (
  attempt_id   uuid not null references public.attempts(id) on delete cascade,
  question_id  uuid not null references public.questions(id) on delete cascade,
  primary key (attempt_id, question_id)
);

create index if not exists idx_attempt_questions_attempt on public.attempt_questions(attempt_id);
create index if not exists idx_attempt_questions_question on public.attempt_questions(question_id);

-- ============================================================
-- RLS for attempt_questions
-- ============================================================
alter table public.attempt_questions enable row level security;

-- Students can read only their own attempt's question snapshot.
-- No direct-insert policy: writes go through the SECURITY DEFINER RPC below.
create policy "attempt_questions_student_own" on public.attempt_questions
  for select using (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_questions.attempt_id
        and a.student_id = auth.uid()
    )
  );

-- ============================================================
-- RPC: start_attempt_with_snapshot
-- ============================================================
-- Creates an attempt row + snapshots the current is_current=true questions
-- in a single transaction. SECURITY DEFINER runs with elevated privileges
-- so the student cannot directly write attempt_questions.
--
-- Enforces:
-- a) Caller is a student (not teacher or anonymous)
-- b) Student is enrolled in the assessment's lesson's class
-- c) Lesson is published
-- d) Assessment has at least one is_current=true question (fails transaction if not)
-- e) Question belongs to the attempt's assessment (q.assessment_id = a.assessment_id)
-- f) Snapshot is immutable (idempotent: does nothing if already exists)
--
-- Returns: the new attempt's id and started_at, or the existing attempt's row
-- if the student already has an attempt for this assessment.
-- Raises exception if validation fails.
create or replace function public.start_attempt_with_snapshot(p_assessment_id uuid)
returns table (attempt_id uuid, started_at timestamptz, snapshot_created boolean)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_attempt_id    uuid;
  v_started_at    timestamptz;
  v_had_snapshot  boolean;
  v_caller_role   text;
  v_lesson_id     uuid;
  v_class_id      uuid;
  v_lesson_status text;
  v_enrolled      boolean;
  v_question_count int;
begin
  -- Verify caller is an authenticated student (not anonymous or teacher)
  -- Read directly from public.profiles under empty search_path.
  -- Inline the role check instead of calling current_user_role() which references
  -- unqualified tables and would fail under our empty search_path.
  select p.role into v_caller_role
    from public.profiles p
   where p.id = auth.uid();

  if v_caller_role is null then
    raise exception 'User not found';
  end if;

  if v_caller_role != 'student' then
    raise exception 'Only students can start attempts';
  end if;

  -- Fetch assessment's lesson and verify it's published
  select l.id, l.class_id, l.status
    into v_lesson_id, v_class_id, v_lesson_status
    from public.assessments asmnt
    join public.lessons l on l.id = asmnt.lesson_id
   where asmnt.id = p_assessment_id;

  if v_lesson_id is null then
    raise exception 'Assessment not found';
  end if;

  if v_lesson_status != 'published' then
    raise exception 'Lesson is not published';
  end if;

  -- Verify student is enrolled in the lesson's class
  select exists(
    select 1 from public.enrollments e
     where e.class_id = v_class_id
       and e.student_id = auth.uid()
  ) into v_enrolled;

  if not v_enrolled then
    raise exception 'Student not enrolled in this class';
  end if;

  -- Count is_current=true questions for this assessment (must be > 0)
  select count(*)
    into v_question_count
    from public.questions q
   where q.assessment_id = p_assessment_id
     and q.is_current = true;

  if v_question_count = 0 then
    raise exception 'Assessment has no current questions';
  end if;

  -- Check whether this student already has an attempt for this assessment
  select a.id, a.started_at
    into v_attempt_id, v_started_at
    from public.attempts a
   where a.assessment_id = p_assessment_id
     and a.student_id = auth.uid()
   limit 1;

  if v_attempt_id is null then
    -- Create new attempt.
    -- INSERT alias + #variable_conflict use_column resolves 42702 ambiguity.
    insert into public.attempts as a (assessment_id, student_id, status)
    values (p_assessment_id, auth.uid(), 'in_progress')
    returning a.id, a.started_at into v_attempt_id, v_started_at;
  end if;

  -- Check whether snapshot already exists for this attempt (idempotent guard)
  select exists(
    select 1 from public.attempt_questions aq where aq.attempt_id = v_attempt_id
  ) into v_had_snapshot;

  if not v_had_snapshot then
    -- Snapshot only is_current=true questions that belong to this assessment.
    -- The join to assessments guarantees question-to-assessment membership.
    -- No arbitrary question IDs can be injected here.
    insert into public.attempt_questions (attempt_id, question_id)
    select v_attempt_id, q.id
      from public.questions q
      join public.assessments asmnt on asmnt.id = q.assessment_id
     where asmnt.id = p_assessment_id
       and q.is_current = true
    on conflict (attempt_id, question_id) do nothing;
  end if;

  return query select v_attempt_id, v_started_at, (not v_had_snapshot);
end;
$$;

-- Revoke default public execute permission and grant only to authenticated users
revoke execute on function public.start_attempt_with_snapshot(uuid) from public;
revoke execute on function public.start_attempt_with_snapshot(uuid) from anon;
grant execute on function public.start_attempt_with_snapshot(uuid) to authenticated;

-- ============================================================
-- Backfill existing attempts with current question snapshots
-- ============================================================
-- For every existing attempt that has no snapshot yet, capture the
-- current is_current=true questions for its assessment. Best-effort
-- for pre-migration data.
insert into public.attempt_questions (attempt_id, question_id)
select a.id, q.id
  from public.attempts a
  join public.questions q on q.assessment_id = a.assessment_id and q.is_current = true
 where not exists (
   select 1 from public.attempt_questions aq where aq.attempt_id = a.id
 )
on conflict (attempt_id, question_id) do nothing;
