-- EduChimera — Initial Schema
-- Run this in Supabase SQL Editor or via supabase db push

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ============================================================
-- PROFILES
-- ============================================================
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null check (role in ('teacher', 'student')),
  full_name   text not null default '',
  created_at  timestamptz not null default now()
);

-- Trigger: create profile row on new auth user
create or replace function handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into profiles (id, role, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'role', 'student'),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ============================================================
-- CLASSES
-- ============================================================
create table if not exists classes (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references profiles(id) on delete cascade,
  name        text not null,
  level       text not null check (level in ('JSS1','JSS2','JSS3','SS1','SS2','SS3')),
  subject     text not null,
  created_at  timestamptz not null default now()
);

-- ============================================================
-- ENROLLMENTS
-- ============================================================
create table if not exists enrollments (
  class_id    uuid not null references classes(id) on delete cascade,
  student_id  uuid not null references profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (class_id, student_id)
);

-- ============================================================
-- LESSONS
-- ============================================================
create table if not exists lessons (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references classes(id) on delete cascade,
  title        text not null,
  subject      text not null,
  level        text not null check (level in ('JSS1','JSS2','JSS3','SS1','SS2','SS3')),
  description  text not null default '',
  objectives   text[] not null default '{}',
  status       text not null default 'draft' check (status in ('draft','published')),
  video_url    text,
  video_type   text check (video_type in ('youtube','mp4_upload','https_link')),
  pasted_text  text,
  is_demo      boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ============================================================
-- LESSON FILES
-- ============================================================
create table if not exists lesson_files (
  id              uuid primary key default gen_random_uuid(),
  lesson_id       uuid not null references lessons(id) on delete cascade,
  storage_path    text not null,
  file_name       text not null,
  file_type       text not null check (file_type in ('text/plain','application/pdf')),
  extracted_text  text,
  created_at      timestamptz not null default now()
);

-- ============================================================
-- SOURCE CHUNKS
-- ============================================================
create table if not exists source_chunks (
  id           uuid primary key default gen_random_uuid(),
  lesson_id    uuid not null references lessons(id) on delete cascade,
  content      text not null,
  chunk_index  int not null,
  char_start   int not null,
  char_end     int not null,
  unique(lesson_id, chunk_index)
);

-- ============================================================
-- ASSESSMENTS
-- ============================================================
create table if not exists assessments (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references lessons(id) on delete cascade,
  settings    jsonb not null default '{"duration_mins": null, "pass_pct": 50, "release_policy": "immediate", "question_count": 5}',
  created_at  timestamptz not null default now(),
  unique(lesson_id)  -- one assessment per lesson
);

-- ============================================================
-- QUESTIONS (student-readable metadata only)
-- ============================================================
create table if not exists questions (
  id               uuid primary key default gen_random_uuid(),
  assessment_id    uuid not null references assessments(id) on delete cascade,
  type             text not null check (type in ('mcq','tf')),
  question_text    text not null,
  options          jsonb not null,  -- array of strings
  concept          text not null,
  difficulty       text not null check (difficulty in ('easy','medium','hard')),
  source_chunk_id  uuid references source_chunks(id),
  supporting_quote text not null,
  quote_verified   boolean not null default false,
  order_index      int not null default 0
);

-- ============================================================
-- ANSWER KEYS (teacher + server only — RLS denies students)
-- ============================================================
create table if not exists answer_keys (
  id              uuid primary key default gen_random_uuid(),
  question_id     uuid not null references questions(id) on delete cascade,
  correct_answer  text not null,
  explanation     text not null,
  unique(question_id)
);

-- ============================================================
-- ATTEMPTS
-- ============================================================
create table if not exists attempts (
  id             uuid primary key default gen_random_uuid(),
  assessment_id  uuid not null references assessments(id) on delete cascade,
  student_id     uuid not null references profiles(id) on delete cascade,
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score_pct      numeric(5,2),
  status         text not null default 'in_progress' check (status in ('in_progress','submitted','expired')),
  unique(assessment_id, student_id)  -- one attempt per student per assessment
);

-- ============================================================
-- ATTEMPT ANSWERS
-- ============================================================
create table if not exists attempt_answers (
  id               uuid primary key default gen_random_uuid(),
  attempt_id       uuid not null references attempts(id) on delete cascade,
  question_id      uuid not null references questions(id) on delete cascade,
  selected_answer  text,
  is_correct       boolean,
  unique(attempt_id, question_id)
);

-- ============================================================
-- INDEXES
-- ============================================================
create index if not exists idx_classes_teacher on classes(teacher_id);
create index if not exists idx_lessons_class on lessons(class_id);
create index if not exists idx_lessons_status on lessons(status);
create index if not exists idx_source_chunks_lesson on source_chunks(lesson_id);
create index if not exists idx_questions_assessment on questions(assessment_id);
create index if not exists idx_attempts_student on attempts(student_id);
create index if not exists idx_attempt_answers_attempt on attempt_answers(attempt_id);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

alter table profiles enable row level security;
alter table classes enable row level security;
alter table enrollments enable row level security;
alter table lessons enable row level security;
alter table lesson_files enable row level security;
alter table source_chunks enable row level security;
alter table assessments enable row level security;
alter table questions enable row level security;
alter table answer_keys enable row level security;
alter table attempts enable row level security;
alter table attempt_answers enable row level security;

-- Helper: get current user role
create or replace function current_user_role()
returns text language sql security definer stable as $$
  select role from profiles where id = auth.uid()
$$;

-- Helper: is user a teacher?
create or replace function is_teacher()
returns boolean language sql security definer stable as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher')
$$;

-- profiles: own row only
create policy "profiles_own" on profiles
  for all using (id = auth.uid());

-- classes: teacher sees own; students see classes they're enrolled in
create policy "classes_teacher_own" on classes
  for all using (teacher_id = auth.uid());
create policy "classes_student_enrolled" on classes
  for select using (
    exists (select 1 from enrollments where class_id = classes.id and student_id = auth.uid())
  );

-- enrollments: teacher sees enrollments for own classes; student sees own
create policy "enrollments_teacher" on enrollments
  for select using (
    exists (select 1 from classes where id = class_id and teacher_id = auth.uid())
  );
create policy "enrollments_student_own" on enrollments
  for select using (student_id = auth.uid());
create policy "enrollments_student_enroll" on enrollments
  for insert with check (student_id = auth.uid());

-- lessons: teacher sees own class's lessons; student sees published only for enrolled class
create policy "lessons_teacher" on lessons
  for all using (
    exists (select 1 from classes where id = class_id and teacher_id = auth.uid())
  );
create policy "lessons_student_published" on lessons
  for select using (
    status = 'published' and
    exists (
      select 1 from enrollments e
      join classes c on c.id = e.class_id
      where c.id = lessons.class_id and e.student_id = auth.uid()
    )
  );

-- lesson_files: same as lessons
create policy "lesson_files_teacher" on lesson_files
  for all using (
    exists (
      select 1 from lessons l
      join classes c on c.id = l.class_id
      where l.id = lesson_id and c.teacher_id = auth.uid()
    )
  );
create policy "lesson_files_student" on lesson_files
  for select using (
    exists (
      select 1 from lessons l
      join enrollments e on e.class_id = l.class_id
      where l.id = lesson_id and e.student_id = auth.uid() and l.status = 'published'
    )
  );

-- source_chunks: same access as lessons
create policy "source_chunks_teacher" on source_chunks
  for all using (
    exists (
      select 1 from lessons l
      join classes c on c.id = l.class_id
      where l.id = lesson_id and c.teacher_id = auth.uid()
    )
  );
create policy "source_chunks_student" on source_chunks
  for select using (
    exists (
      select 1 from lessons l
      join enrollments e on e.class_id = l.class_id
      where l.id = lesson_id and e.student_id = auth.uid() and l.status = 'published'
    )
  );

-- assessments: teacher sees own; student sees for published enrolled lessons
create policy "assessments_teacher" on assessments
  for all using (
    exists (
      select 1 from lessons l
      join classes c on c.id = l.class_id
      where l.id = lesson_id and c.teacher_id = auth.uid()
    )
  );
create policy "assessments_student" on assessments
  for select using (
    exists (
      select 1 from lessons l
      join enrollments e on e.class_id = l.class_id
      where l.id = lesson_id and e.student_id = auth.uid() and l.status = 'published'
    )
  );

-- questions: same as assessments
create policy "questions_teacher" on questions
  for all using (
    exists (
      select 1 from assessments a
      join lessons l on l.id = a.lesson_id
      join classes c on c.id = l.class_id
      where a.id = assessment_id and c.teacher_id = auth.uid()
    )
  );
create policy "questions_student" on questions
  for select using (
    exists (
      select 1 from assessments a
      join lessons l on l.id = a.lesson_id
      join enrollments e on e.class_id = l.class_id
      where a.id = assessment_id and e.student_id = auth.uid() and l.status = 'published'
    )
  );

-- answer_keys: teacher only; students CANNOT read
create policy "answer_keys_teacher_only" on answer_keys
  for all using (
    exists (
      select 1 from questions q
      join assessments a on a.id = q.assessment_id
      join lessons l on l.id = a.lesson_id
      join classes c on c.id = l.class_id
      where q.id = question_id and c.teacher_id = auth.uid()
    )
  );
-- Explicitly deny students (belt-and-suspenders)
create policy "answer_keys_deny_students" on answer_keys
  as restrictive
  for select using (
    not exists (select 1 from profiles where id = auth.uid() and role = 'student')
  );

-- attempts: student sees own; teacher sees for own lessons
create policy "attempts_student_own" on attempts
  for all using (student_id = auth.uid());
create policy "attempts_teacher_view" on attempts
  for select using (
    exists (
      select 1 from assessments a
      join lessons l on l.id = a.lesson_id
      join classes c on c.id = l.class_id
      where a.id = assessment_id and c.teacher_id = auth.uid()
    )
  );

-- attempt_answers: student sees own; teacher sees for own lessons
create policy "attempt_answers_student_own" on attempt_answers
  for all using (
    exists (select 1 from attempts where id = attempt_id and student_id = auth.uid())
  );
create policy "attempt_answers_teacher_view" on attempt_answers
  for select using (
    exists (
      select 1 from attempts at
      join assessments a on a.id = at.assessment_id
      join lessons l on l.id = a.lesson_id
      join classes c on c.id = l.class_id
      where at.id = attempt_id and c.teacher_id = auth.uid()
    )
  );
