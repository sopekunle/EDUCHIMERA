-- EduChimera Demo Seed
-- ⚠ FICTIONAL DATA — for hackathon demonstration only
-- Safe to run more than once: existing demo records are detected and reused.
-- New records are only inserted when the corresponding row does not yet exist.
-- Run AFTER all migrations (001 through 005).
-- Demo accounts must already exist in Supabase Auth (teacher@educhimera.demo,
-- student@educhimera.demo). See README for setup steps.

do $$
declare
  v_teacher_id  uuid;
  v_student_id  uuid;
  v_class_id    uuid;
  v_lesson_id   uuid;
  v_chunk_id_1  uuid;
  v_chunk_id_2  uuid;
  v_chunk_id_3  uuid;
  v_asmt_id     uuid;
  v_q1_id       uuid;
  v_q2_id       uuid;
  v_q3_id       uuid;
  v_q4_id       uuid;
  v_q5_id       uuid;
  v_attempt_id  uuid;
begin
  -- ── 1. Resolve demo accounts ──────────────────────────────────────────────
  -- Use table alias u to avoid any ambiguity with PL/pgSQL variable names.
  select u.id into v_teacher_id
  from auth.users u
  where u.email = 'teacher@educhimera.demo'
  limit 1;

  select u.id into v_student_id
  from auth.users u
  where u.email = 'student@educhimera.demo'
  limit 1;

  if v_teacher_id is null or v_student_id is null then
    raise notice 'Demo auth accounts not found. Create them first (see README).';
    return;
  end if;

  -- ── 2. Profiles (upsert — only full_name; role is set by the trigger) ─────
  -- Do NOT set role here: migration 003 hard-codes role='student' on new users,
  -- and migration 004 blocks role changes via RLS.  The demo teacher account was
  -- created with role='teacher' via the seed path that bypasses the trigger, so
  -- we preserve whatever role is already in the DB and only refresh the display name.
  insert into profiles (id, role, full_name)
  values
    (v_teacher_id, 'teacher', 'Ms. Adaeze Obi'),
    (v_student_id, 'student', 'Chidi Eze')
  on conflict (id) do update
    set full_name = excluded.full_name;
  -- ↑ role is intentionally NOT updated: preserves the existing role and avoids
  --   accidentally demoting the demo teacher or promoting the demo student.

  -- ── 3. Demo class — reuse if already present ──────────────────────────────
  -- Qualify every column with the table alias c to avoid confusion with the
  -- PL/pgSQL variable v_class_id, v_teacher_id.
  select c.id into v_class_id
  from classes c
  where c.teacher_id = v_teacher_id   -- ← variable, not a self-reference
    and c.name       = 'SS1 Biology — Set A'
    and c.level      = 'SS1'
  limit 1;

  if v_class_id is null then
    insert into classes (id, teacher_id, name, level, subject)
    values (gen_random_uuid(), v_teacher_id, 'SS1 Biology — Set A', 'SS1', 'Biology')
    returning id into v_class_id;
    raise notice 'Created demo class %', v_class_id;
  else
    raise notice 'Reusing existing demo class %', v_class_id;
  end if;

  -- ── 4. Enrollment — idempotent via ON CONFLICT ────────────────────────────
  insert into enrollments (class_id, student_id)
  values (v_class_id, v_student_id)
  on conflict (class_id, student_id) do nothing;

  -- ── 5. Demo lesson — reuse if already present ─────────────────────────────
  -- Qualify columns with alias l; compare against v_class_id (the variable).
  select l.id into v_lesson_id
  from lessons l
  where l.class_id = v_class_id      -- ← variable, not a self-reference
    and l.is_demo  = true
    and l.title    = 'Photosynthesis in Plants'
  limit 1;

  if v_lesson_id is null then
    insert into lessons (
      id, class_id, title, subject, level, description, objectives,
      status, video_url, video_type, pasted_text, is_demo
    ) values (
      gen_random_uuid(),
      v_class_id,
      'Photosynthesis in Plants',
      'Biology',
      'SS1',
      'An introduction to the process of photosynthesis, covering light-dependent and light-independent reactions, the role of chlorophyll, and factors affecting the rate of photosynthesis.',
      array[
        'Define photosynthesis and state the overall equation',
        'Distinguish between light-dependent and light-independent reactions',
        'Identify the factors that affect the rate of photosynthesis',
        'Explain the role of chlorophyll in capturing light energy'
      ],
      'published',
      'https://www.youtube.com/watch?v=UPBMG5EYydo',
      'youtube',
      E'Photosynthesis is the process by which green plants, algae, and some bacteria convert light energy, usually from the sun, into chemical energy stored in glucose. This process takes place mainly in the leaves of plants, specifically within the chloroplasts.\n\nThe overall equation for photosynthesis is:\n6CO₂ + 6H₂O + light energy → C₆H₁₂O₆ + 6O₂\nCarbon dioxide and water, in the presence of light energy, are converted into glucose and oxygen.\n\nPhotosynthesis occurs in two main stages: the light-dependent reactions and the light-independent reactions (also called the Calvin cycle).\n\nIn the light-dependent reactions, which occur in the thylakoid membranes of the chloroplast, light energy is absorbed by chlorophyll and used to split water molecules in a process called photolysis. This releases oxygen as a by-product and produces ATP and NADPH, which are energy carriers.\n\nIn the light-independent reactions, which occur in the stroma of the chloroplast, carbon dioxide is fixed and combined with hydrogen (from NADPH) to produce glucose. This stage does not directly require light but depends on the ATP and NADPH produced in the first stage.\n\nChlorophyll is the primary pigment responsible for absorbing light energy. It absorbs light most effectively in the red and blue parts of the visible spectrum and reflects green light, which is why leaves appear green.\n\nSeveral factors affect the rate of photosynthesis:\n1. Light intensity: Increasing light intensity increases the rate of photosynthesis up to a certain point, after which the rate levels off because other factors become limiting.\n2. Carbon dioxide concentration: Higher CO₂ levels increase the rate of photosynthesis up to the point where another factor is limiting.\n3. Temperature: Photosynthesis is controlled by enzymes, so temperature affects the rate. Optimal temperature is typically around 25–35°C. Very high temperatures denature the enzymes.\n4. Water availability: Water is a raw material for photosynthesis. Water shortage causes stomata to close, reducing CO₂ entry and slowing photosynthesis.',
      true
    ) returning id into v_lesson_id;
    raise notice 'Created demo lesson %', v_lesson_id;
  else
    raise notice 'Reusing existing demo lesson %', v_lesson_id;
  end if;

  -- ── 6. Source chunks — only insert if none exist for this lesson ──────────
  -- Qualify sc.lesson_id against v_lesson_id (the variable).
  if not exists (
    select 1 from source_chunks sc where sc.lesson_id = v_lesson_id
  ) then
    insert into source_chunks (id, lesson_id, content, chunk_index, char_start, char_end)
    values (gen_random_uuid(), v_lesson_id,
      'Photosynthesis is the process by which green plants, algae, and some bacteria convert light energy, usually from the sun, into chemical energy stored in glucose. This process takes place mainly in the leaves of plants, specifically within the chloroplasts.',
      0, 0, 258)
    returning id into v_chunk_id_1;

    insert into source_chunks (id, lesson_id, content, chunk_index, char_start, char_end)
    values (gen_random_uuid(), v_lesson_id,
      'In the light-dependent reactions, which occur in the thylakoid membranes of the chloroplast, light energy is absorbed by chlorophyll and used to split water molecules in a process called photolysis. This releases oxygen as a by-product and produces ATP and NADPH, which are energy carriers.',
      2, 500, 793)
    returning id into v_chunk_id_2;

    insert into source_chunks (id, lesson_id, content, chunk_index, char_start, char_end)
    values (gen_random_uuid(), v_lesson_id,
      'Chlorophyll is the primary pigment responsible for absorbing light energy. It absorbs light most effectively in the red and blue parts of the visible spectrum and reflects green light, which is why leaves appear green.',
      4, 1000, 1221)
    returning id into v_chunk_id_3;

    raise notice 'Created 3 source chunks for lesson %', v_lesson_id;
  else
    -- Reuse existing chunk IDs (needed as FK for question inserts below).
    -- Qualify sc.lesson_id against v_lesson_id to avoid self-reference.
    select sc.id into v_chunk_id_1
    from source_chunks sc
    where sc.lesson_id = v_lesson_id and sc.chunk_index = 0 limit 1;

    select sc.id into v_chunk_id_2
    from source_chunks sc
    where sc.lesson_id = v_lesson_id and sc.chunk_index = 2 limit 1;

    select sc.id into v_chunk_id_3
    from source_chunks sc
    where sc.lesson_id = v_lesson_id and sc.chunk_index = 4 limit 1;

    raise notice 'Reusing existing source chunks for lesson %', v_lesson_id;
  end if;

  -- ── 7. Assessment — reuse if already present (unique per lesson) ──────────
  -- assessments has a unique(lesson_id) constraint, so at most one exists.
  select a.id into v_asmt_id
  from assessments a
  where a.lesson_id = v_lesson_id   -- ← variable, not a self-reference
  limit 1;

  if v_asmt_id is null then
    insert into assessments (id, lesson_id, settings)
    values (
      gen_random_uuid(), v_lesson_id,
      '{"duration_mins": null, "pass_pct": 50, "release_policy": "immediate", "question_count": 5}'::jsonb
    ) returning id into v_asmt_id;
    raise notice 'Created demo assessment %', v_asmt_id;
  else
    raise notice 'Reusing existing demo assessment %', v_asmt_id;
  end if;

  -- ── 8. Questions — only insert if none exist for this assessment ──────────
  if not exists (
    select 1 from questions q where q.assessment_id = v_asmt_id
  ) then

    insert into questions (
      id, assessment_id, type, question_text, options, concept,
      difficulty, source_chunk_id, supporting_quote, quote_verified, order_index
    ) values (
      gen_random_uuid(), v_asmt_id, 'mcq',
      'What is photosynthesis?',
      '["A. The process by which animals break down food", "B. The process by which green plants convert light energy into chemical energy stored in glucose", "C. The process by which plants absorb water from the soil", "D. The process by which plants release carbon dioxide"]'::jsonb,
      'definition-of-photosynthesis', 'easy', v_chunk_id_1,
      'Photosynthesis is the process by which green plants, algae, and some bacteria convert light energy, usually from the sun, into chemical energy stored in glucose.',
      true, 0
    ) returning id into v_q1_id;

    insert into questions (
      id, assessment_id, type, question_text, options, concept,
      difficulty, source_chunk_id, supporting_quote, quote_verified, order_index
    ) values (
      gen_random_uuid(), v_asmt_id, 'mcq',
      'Where do the light-dependent reactions of photosynthesis occur?',
      '["A. The stroma of the chloroplast", "B. The nucleus of the cell", "C. The thylakoid membranes of the chloroplast", "D. The mitochondria"]'::jsonb,
      'light-dependent-reactions', 'medium', v_chunk_id_2,
      'light energy is absorbed by chlorophyll and used to split water molecules in a process called photolysis',
      true, 1
    ) returning id into v_q2_id;

    insert into questions (
      id, assessment_id, type, question_text, options, concept,
      difficulty, source_chunk_id, supporting_quote, quote_verified, order_index
    ) values (
      gen_random_uuid(), v_asmt_id, 'tf',
      'Chlorophyll absorbs light most effectively in the green part of the visible spectrum.',
      '["True", "False"]'::jsonb,
      'chlorophyll-and-light', 'easy', v_chunk_id_3,
      'It absorbs light most effectively in the red and blue parts of the visible spectrum and reflects green light',
      true, 2
    ) returning id into v_q3_id;

    insert into questions (
      id, assessment_id, type, question_text, options, concept,
      difficulty, source_chunk_id, supporting_quote, quote_verified, order_index
    ) values (
      gen_random_uuid(), v_asmt_id, 'mcq',
      'What is released as a by-product of the light-dependent reactions?',
      '["A. Carbon dioxide", "B. Glucose", "C. Oxygen", "D. Water"]'::jsonb,
      'light-dependent-reactions', 'easy', v_chunk_id_2,
      'This releases oxygen as a by-product and produces ATP and NADPH, which are energy carriers.',
      true, 3
    ) returning id into v_q4_id;

    insert into questions (
      id, assessment_id, type, question_text, options, concept,
      difficulty, source_chunk_id, supporting_quote, quote_verified, order_index
    ) values (
      gen_random_uuid(), v_asmt_id, 'mcq',
      'Which factor causes stomata to close, thereby reducing the rate of photosynthesis?',
      '["A. High light intensity", "B. High temperature", "C. Water shortage", "D. Increased carbon dioxide"]'::jsonb,
      'factors-affecting-photosynthesis', 'medium', v_chunk_id_1,
      'Water shortage causes stomata to close, reducing CO₂ entry and slowing photosynthesis.',
      true, 4
    ) returning id into v_q5_id;

    -- Answer keys (server-only table; this runs as service-role in SQL Editor)
    insert into answer_keys (question_id, correct_answer, explanation) values
      (v_q1_id, 'B', 'Photosynthesis converts light energy into chemical energy (glucose) in green plants, algae, and some bacteria.'),
      (v_q2_id, 'C', 'The thylakoid membranes house the photosystems and electron transport chains needed for the light-dependent reactions.'),
      (v_q3_id, 'False', 'Chlorophyll absorbs red and blue light and reflects green light — it does NOT absorb green light effectively.'),
      (v_q4_id, 'C', 'Photolysis splits water, releasing oxygen as a by-product, along with hydrogen ions used to reduce NADP⁺.'),
      (v_q5_id, 'C', 'When water is scarce, guard cells lose turgor and stomata close, cutting off CO₂ supply and slowing photosynthesis.');

    raise notice 'Created 5 demo questions and answer keys for assessment %', v_asmt_id;
  else
    -- Reuse question IDs — needed to insert attempt_answers below.
    select q.id into v_q1_id from questions q where q.assessment_id = v_asmt_id and q.order_index = 0 limit 1;
    select q.id into v_q2_id from questions q where q.assessment_id = v_asmt_id and q.order_index = 1 limit 1;
    select q.id into v_q3_id from questions q where q.assessment_id = v_asmt_id and q.order_index = 2 limit 1;
    select q.id into v_q4_id from questions q where q.assessment_id = v_asmt_id and q.order_index = 3 limit 1;
    select q.id into v_q5_id from questions q where q.assessment_id = v_asmt_id and q.order_index = 4 limit 1;
    raise notice 'Reusing existing questions for assessment %', v_asmt_id;
  end if;

  -- ── 9. Seeded attempt — only insert if none exists for this student+assessment
  -- Qualify at.assessment_id and at.student_id against the variables.
  if not exists (
    select 1 from attempts at
    where at.assessment_id = v_asmt_id      -- ← variable
      and at.student_id    = v_student_id   -- ← variable
  ) then
    insert into attempts (id, assessment_id, student_id, started_at, submitted_at, score_pct, status)
    values (
      gen_random_uuid(), v_asmt_id, v_student_id,
      now() - interval '1 hour',
      now() - interval '55 minutes',
      60.00, 'submitted'
    ) returning id into v_attempt_id;

    insert into attempt_answers (attempt_id, question_id, selected_answer, is_correct) values
      (v_attempt_id, v_q1_id, 'B',    true),
      (v_attempt_id, v_q2_id, 'C',    true),
      (v_attempt_id, v_q3_id, 'True', false),
      (v_attempt_id, v_q4_id, 'C',    true),
      (v_attempt_id, v_q5_id, 'A',    false);

    raise notice 'Created seeded demo attempt % (60%%)', v_attempt_id;
  else
    raise notice 'Seeded attempt already exists for student % on assessment %',
      v_student_id, v_asmt_id;
  end if;

  raise notice 'Seed complete. Class: %, Lesson: %, Assessment: %',
    v_class_id, v_lesson_id, v_asmt_id;
end $$;
