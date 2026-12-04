-- =============================================================================
-- RPC structural verification for start_attempt_with_snapshot()
-- Migration 011 — EduChimera
--
-- READ-ONLY: Every statement here is a SELECT or pg_catalog read.
-- No rows are written, no transactions are opened, nothing is rolled back.
-- Safe to run in the Supabase SQL Editor against the live project.
--
-- WHAT THIS CHECKS
-- ----------------
-- 1. Function exists in public schema with SECURITY DEFINER
-- 2. search_path is set to '' (empty) — prevents search-path injection
-- 3. EXECUTE revoked from PUBLIC (grantee OID 0 has no entry)
-- 4. EXECUTE revoked from anon role
-- 5. EXECUTE granted to authenticated role
-- 6. attempt_questions table exists with RLS enabled
-- 7. attempt_questions has no INSERT policy (students cannot write directly)
-- 8. attempt_questions SELECT policy exists (students read their own rows)
-- 9. questions.is_current column exists with correct type and default
--
-- WHAT THIS CANNOT CHECK WITHOUT WRITES
-- --------------------------------------
-- The behavioral tests (empty-question guard, role rejection, enrollment
-- check, snapshot contents, idempotency) require INSERT + DELETE against
-- real tables. Run those against a Supabase branch database:
--
--   1. Dashboard → Branches → Create branch (copies schema + data)
--   2. Run the behavioral tests there; discard the branch when done.
--   3. Branch databases are isolated — writes never reach the main project.
--
-- See BEHAVIORAL_TESTS section at the bottom for the branch-safe script.
-- =============================================================================

-- ============================================================
-- CHECK 1: Function exists and is SECURITY DEFINER
-- ============================================================
select
  case
    when count(*) = 0 then 'FAIL: start_attempt_with_snapshot() not found'
    when bool_and(prosecdef) then 'PASS: function exists, SECURITY DEFINER=true'
    else 'FAIL: function exists but SECURITY DEFINER=false'
  end as check_1_secdef
from pg_proc
where proname = 'start_attempt_with_snapshot'
  and pronamespace = 'public'::regnamespace;

-- ============================================================
-- CHECK 2: search_path is empty string
-- ============================================================
select
  case
    when count(*) = 0 then
      'FAIL: function not found'
    when bool_and(
      exists (
        select 1 from unnest(proconfig) cfg
        where cfg = 'search_path='
      )
    ) then
      'PASS: search_path set to empty string'
    else
      'FAIL: search_path not set to empty (check proconfig value below)'
  end as check_2_search_path,
  max(array_to_string(proconfig, ', ')) as proconfig_value
from pg_proc
where proname = 'start_attempt_with_snapshot'
  and pronamespace = 'public'::regnamespace;

-- ============================================================
-- CHECK 3: PUBLIC (grantee OID = 0) has no EXECUTE
-- ============================================================
select
  case
    when not exists (
      select 1
        from pg_proc p
        cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) acl
       where p.oid = 'public.start_attempt_with_snapshot(uuid)'::regprocedure
         and acl.grantee = 0
         and acl.privilege_type = 'EXECUTE'
    ) then 'PASS: EXECUTE not granted to PUBLIC'
    else   'FAIL: EXECUTE is granted to PUBLIC'
  end as check_3_public_revoked;

-- ============================================================
-- CHECK 4: anon role has no EXECUTE
-- ============================================================
select
  case
    when not has_function_privilege('anon', 'public.start_attempt_with_snapshot(uuid)', 'EXECUTE')
    then 'PASS: anon cannot EXECUTE'
    else 'FAIL: anon has EXECUTE'
  end as check_4_anon_revoked;

-- ============================================================
-- CHECK 5: authenticated role has EXECUTE
-- ============================================================
select
  case
    when has_function_privilege('authenticated', 'public.start_attempt_with_snapshot(uuid)', 'EXECUTE')
    then 'PASS: authenticated can EXECUTE'
    else 'FAIL: authenticated cannot EXECUTE'
  end as check_5_authenticated_granted;

-- ============================================================
-- CHECK 6: attempt_questions table exists with RLS enabled
-- ============================================================
select
  case
    when count(*) = 0 then
      'FAIL: attempt_questions table not found'
    when bool_and(relrowsecurity) then
      'PASS: table exists, RLS enabled'
    else
      'FAIL: table exists but RLS is disabled'
  end as check_6_table_rls
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'attempt_questions';

-- ============================================================
-- CHECK 7: No INSERT policy on attempt_questions for any role
-- (students must not be able to write rows directly)
-- ============================================================
select
  case
    when count(*) = 0 then
      'PASS: no INSERT policy on attempt_questions'
    else
      'FAIL: INSERT policy exists — students may write directly: ' ||
      string_agg(polname, ', ')
  end as check_7_no_insert_policy
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'attempt_questions'
  and p.polcmd = 'a';  -- 'a' = INSERT in pg_policy.polcmd

-- ============================================================
-- CHECK 8: SELECT policy exists on attempt_questions
-- ============================================================
select
  case
    when count(*) > 0 then
      'PASS: SELECT policy exists (' || string_agg(polname, ', ') || ')'
    else
      'FAIL: no SELECT policy on attempt_questions'
  end as check_8_select_policy_exists
from pg_policy p
join pg_class c on c.oid = p.polrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'attempt_questions'
  and p.polcmd = 'r';  -- 'r' = SELECT

-- ============================================================
-- CHECK 9: questions.is_current column exists (migration 010)
-- ============================================================
select
  case
    when count(*) = 0 then
      'FAIL: questions.is_current column not found (migration 010 not applied?)'
    when bool_and(data_type = 'boolean') then
      'PASS: questions.is_current exists, type=boolean, default=' ||
      max(coalesce(column_default, 'NULL'))
    else
      'FAIL: questions.is_current has unexpected type: ' || max(data_type)
  end as check_9_is_current_column
from information_schema.columns
where table_schema = 'public'
  and table_name   = 'questions'
  and column_name  = 'is_current';


-- =============================================================================
-- BEHAVIORAL TESTS — run these on a Supabase BRANCH, not the live project
-- =============================================================================
--
-- A Supabase branch is a full isolated copy of your schema and data.
-- Writes to a branch never reach the main project. Discard the branch when done.
--
-- HOW TO CREATE A BRANCH:
--   Dashboard → Branches → Create branch → (name it e.g. "rpc-test") → Create
--   Wait ~60 s for the branch database to be ready.
--   Open the branch's SQL Editor (selector at top of Branches page).
--
-- The behavioral tests need three real auth users. Because a branch copies
-- auth.users from main, your existing teacher and student accounts are already
-- present. Find their UUIDs in the branch's Authentication → Users tab, then
-- replace the placeholders below.
--
-- After the branch tests pass, delete the branch.
-- Dashboard → Branches → (branch row) → Delete branch
--
-- ---- PASTE THE BLOCK BELOW INTO THE BRANCH SQL EDITOR ----
/*

-- Replace with real UUIDs from the branch's Authentication → Users tab.
-- test_teacher_id : any user whose profile has role = 'teacher'
-- test_student_id : any user whose profile has role = 'student'
-- test_other_id   : any DIFFERENT student who shares no class with test_student_id
--                   OR any student who has never enrolled in any class.
--                   The test creates its own fixture class; it only requires
--                   that this user is NOT already enrolled in that fixture class,
--                   which is guaranteed because the class is brand-new.
set local "app.test_teacher_id"  to 'REPLACE-ME';
set local "app.test_student_id"  to 'REPLACE-ME';
set local "app.test_other_id"    to 'REPLACE-ME';

do $$
declare
  v_teacher      uuid := current_setting('app.test_teacher_id')::uuid;
  v_student      uuid := current_setting('app.test_student_id')::uuid;
  v_other        uuid := current_setting('app.test_other_id')::uuid;

  v_class        uuid := 'fffe4444-4444-4444-8444-444444444444';
  v_lesson       uuid := 'fffe5555-5555-4555-8555-555555555555';
  v_empty_lesson uuid := 'fffe5555-5555-4555-9555-555555555555';
  v_asmt         uuid := 'fffe6666-6666-4666-8666-666666666666';
  v_asmt_empty   uuid := 'fffe7777-7777-4777-8777-777777777777';
  v_q1           uuid := 'fffe8888-8888-4888-8888-888888888888';
  v_q2           uuid := 'fffe9999-9999-4999-8999-999999999999';
  v_stale        uuid := 'fffeaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

  v_names        text[]    := array[]::text[];
  v_passed       boolean[] := array[]::boolean[];
  v_raised       boolean;
  v_orphans      int;
  v_ret_id       uuid;
  v_ret_id2      uuid;
  v_snap_created  boolean;
  v_snap_created2 boolean;
  v_snap_n       int;
  v_snap_q1      boolean;
  v_snap_q2      boolean;
  v_stale_in     boolean;
  v_teacher_role text;
  v_student_role text;
  v_other_role   text;
  v_fail_names   text;
  v_i            int;
begin
  raise notice '========================================';
  raise notice 'Behavioral tests (branch database)';
  raise notice '========================================';

  -- Preflight: reject placeholder values
  if v_teacher::text = 'REPLACE-ME' or v_student::text = 'REPLACE-ME' or v_other::text = 'REPLACE-ME' then
    raise exception 'Replace the three REPLACE-ME values with real UUIDs before running.';
  end if;

  -- Preflight: verify roles exist in profiles
  select role into v_teacher_role from public.profiles where id = v_teacher;
  select role into v_student_role from public.profiles where id = v_student;
  select role into v_other_role   from public.profiles where id = v_other;
  if v_teacher_role is null then raise exception 'test_teacher_id not in profiles'; end if;
  if v_teacher_role <> 'teacher' then raise exception 'test_teacher_id role is %, expected teacher', v_teacher_role; end if;
  if v_student_role is null then raise exception 'test_student_id not in profiles'; end if;
  if v_student_role <> 'student' then raise exception 'test_student_id role is %, expected student', v_student_role; end if;
  if v_other_role   is null then raise exception 'test_other_id not in profiles'; end if;
  if v_other_role   <> 'student' then raise exception 'test_other_id role is %, expected student', v_other_role; end if;
  if v_other = v_student then raise exception 'test_other_id and test_student_id must be different users'; end if;

  raise notice 'Preflight OK';

  -- Fixture collision guard
  if exists (select 1 from public.classes where id = v_class)
  or exists (select 1 from public.lessons where id in (v_lesson, v_empty_lesson))
  or exists (select 1 from public.assessments where id in (v_asmt, v_asmt_empty))
  or exists (select 1 from public.questions where id in (v_q1, v_q2, v_stale)) then
    raise exception 'Fixture UUID collision — aborting without writes.';
  end if;

  -- Seed (branch database — writes are safe here)
  insert into public.classes (id, teacher_id, name, level, subject)
  values (v_class, v_teacher, 'RPC Test Class', 'SS1', 'Mathematics');

  insert into public.enrollments (class_id, student_id)
  values (v_class, v_student) on conflict do nothing;

  insert into public.lessons (id, class_id, title, subject, level, status) values
    (v_lesson,       v_class, 'RPC Test Lesson',       'Mathematics', 'SS1', 'published'),
    (v_empty_lesson, v_class, 'RPC Test Lesson Empty', 'Mathematics', 'SS1', 'published');

  insert into public.assessments (id, lesson_id, settings) values
    (v_asmt,       v_lesson,       '{"duration_mins":30,"pass_pct":50,"question_count":2}'),
    (v_asmt_empty, v_empty_lesson, '{"duration_mins":30,"pass_pct":50,"question_count":0}');

  insert into public.questions
    (id, assessment_id, type, question_text, options, concept, difficulty, supporting_quote, is_current, order_index)
  values
    (v_q1, v_asmt, 'mcq', 'RPC Q1?', '["A","B","C","D"]', 'algebra',  'easy',   'q1 quote', true, 0),
    (v_q2, v_asmt, 'mcq', 'RPC Q2?', '["A","B","C","D"]', 'geometry', 'medium', 'q2 quote', true, 1);

  raise notice 'Seed complete';

  -- TEST B1: Empty-question assessment — exception, no orphan
  v_raised := false;
  begin
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_student::text, 'role', 'authenticated')::text, true);
    perform public.start_attempt_with_snapshot(v_asmt_empty);
  exception when others then
    v_raised := sqlerrm ilike '%no current questions%';
    if not v_raised then raise notice 'TEST B1 unexpected error: %', sqlerrm; end if;
  end;
  select count(*)::int into v_orphans from public.attempts where assessment_id = v_asmt_empty;
  v_names := v_names || 'B1: empty-question exception, no orphan';
  v_passed := v_passed || (v_raised and v_orphans = 0);
  if v_raised and v_orphans = 0 then raise notice 'TEST B1 PASS';
  else raise notice 'TEST B1 FAIL: raised=%, orphans=%', v_raised, v_orphans; end if;

  -- TEST B2: Teacher caller rejected
  v_raised := false;
  begin
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_teacher::text, 'role', 'authenticated')::text, true);
    perform public.start_attempt_with_snapshot(v_asmt);
  exception when others then
    v_raised := sqlerrm ilike '%only students%';
    if not v_raised then raise notice 'TEST B2 unexpected: %', sqlerrm; end if;
  end;
  v_names := v_names || 'B2: teacher caller rejected';
  v_passed := v_passed || v_raised;
  if v_raised then raise notice 'TEST B2 PASS'; else raise notice 'TEST B2 FAIL'; end if;

  -- TEST B3: Unenrolled student rejected
  -- test_other_id is not enrolled in v_class (freshly created above), so this
  -- test is valid regardless of what other classes the user belongs to.
  v_raised := false;
  begin
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_other::text, 'role', 'authenticated')::text, true);
    perform public.start_attempt_with_snapshot(v_asmt);
  exception when others then
    v_raised := sqlerrm ilike '%not enrolled%';
    if not v_raised then raise notice 'TEST B3 unexpected: %', sqlerrm; end if;
  end;
  v_names := v_names || 'B3: unenrolled student rejected';
  v_passed := v_passed || v_raised;
  if v_raised then raise notice 'TEST B3 PASS'; else raise notice 'TEST B3 FAIL'; end if;

  -- TEST B4: Valid enrolled student creates attempt + snapshot
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_student::text, 'role', 'authenticated')::text, true);
  select t.attempt_id, t.snapshot_created into v_ret_id, v_snap_created
    from public.start_attempt_with_snapshot(v_asmt) t;
  select count(*)::int into v_snap_n from public.attempt_questions where attempt_id = v_ret_id;
  select exists(select 1 from public.attempt_questions where attempt_id=v_ret_id and question_id=v_q1) into v_snap_q1;
  select exists(select 1 from public.attempt_questions where attempt_id=v_ret_id and question_id=v_q2) into v_snap_q2;
  v_names := v_names || 'B4: valid student creates attempt + snapshot';
  v_passed := v_passed || (v_ret_id is not null and v_snap_created and v_snap_n=2 and v_snap_q1 and v_snap_q2);
  if v_ret_id is not null and v_snap_created and v_snap_n=2 and v_snap_q1 and v_snap_q2
  then raise notice 'TEST B4 PASS: attempt_id=%', v_ret_id;
  else raise notice 'TEST B4 FAIL: id=% created=% n=% q1=% q2=%', v_ret_id,v_snap_created,v_snap_n,v_snap_q1,v_snap_q2; end if;

  -- TEST B5: Idempotency
  select t.attempt_id, t.snapshot_created into v_ret_id2, v_snap_created2
    from public.start_attempt_with_snapshot(v_asmt) t;
  select count(*)::int into v_snap_n from public.attempt_questions where attempt_id = v_ret_id2;
  v_names := v_names || 'B5: idempotency, same attempt, snapshot_created=false';
  v_passed := v_passed || (v_ret_id = v_ret_id2 and not v_snap_created2 and v_snap_n = 2);
  if v_ret_id=v_ret_id2 and not v_snap_created2 and v_snap_n=2
  then raise notice 'TEST B5 PASS: same attempt (%), snapshot intact', v_ret_id2;
  else raise notice 'TEST B5 FAIL: id1=% id2=% created2=% n=%', v_ret_id,v_ret_id2,v_snap_created2,v_snap_n; end if;

  -- TEST B6: Stale question excluded
  insert into public.questions
    (id, assessment_id, type, question_text, options, concept, difficulty, supporting_quote, is_current, order_index)
  values (v_stale, v_asmt, 'mcq', 'Old Q?', '["A","B","C","D"]', 'old', 'easy', 'old quote', false, 99);
  delete from public.attempts where assessment_id = v_asmt and student_id = v_student;
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_student::text, 'role', 'authenticated')::text, true);
  select t.attempt_id into v_ret_id from public.start_attempt_with_snapshot(v_asmt) t;
  select exists(select 1 from public.attempt_questions where attempt_id=v_ret_id and question_id=v_stale) into v_stale_in;
  v_names := v_names || 'B6: stale question excluded from snapshot';
  v_passed := v_passed || (not v_stale_in);
  if not v_stale_in then raise notice 'TEST B6 PASS'; else raise notice 'TEST B6 FAIL: stale included'; end if;

  -- Aggregate
  raise notice '========================================';
  raise notice 'Results: % / % tests passed',
    (select count(*) from unnest(v_passed) p(v) where v),
    array_length(v_passed, 1);
  v_fail_names := '';
  for v_i in 1..array_length(v_passed,1) loop
    if not v_passed[v_i] then v_fail_names := v_fail_names || E'\n  FAIL: ' || v_names[v_i]; end if;
  end loop;
  if v_fail_names <> '' then
    raise notice '========================================';
    raise exception 'Behavioral tests failed:%', v_fail_names;
  else
    raise notice 'All 6 behavioral tests passed.';
    raise notice '========================================';
  end if;
end;
$$;

-- After reviewing results, delete the branch:
-- Dashboard → Branches → (branch row) → Delete branch

*/
-- ---- END BRANCH BLOCK ----
