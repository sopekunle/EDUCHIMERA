# EduChimera MVP — Tasks

Legend: [ ] todo  [x] done  [~] partial  [!] blocked

Status is based on code present in the repository and local checks (lint, typecheck,
tests, build) unless otherwise noted. Items requiring Supabase actions are marked
with the actual outcome where known.

## Milestone 1 — Foundation (Auth + DB)
- [x] M1-1  Scaffold Next.js 14 + TS strict + Tailwind project
         Evidence: package.json, next.config.mjs, tsconfig.json, tailwind.config.ts exist; build passes.
- [x] M1-2  Install deps: supabase-js, zod, pdf-parse, lucide-react, recharts
         Evidence: all packages present; build passes.
- [x] M1-3  Write migration 001_init.sql (all tables + RLS)
         Evidence: supabase/migrations/001_init.sql exists with all 10 tables and RLS policies.
         Supabase action: migration run manually in Supabase SQL Editor (confirmed by user).
- [x] M1-4  Supabase client (browser + server helpers); env vars wired
         Evidence: src/lib/supabase/client.ts, server.ts, middleware.ts exist; .env.example documents all variables.
- [x] M1-5  Auth: sign-in page, sign-up (role select: teacher/student), session middleware
         Evidence: src/app/sign-in/page.tsx, sign-up/page.tsx, src/lib/supabase/middleware.ts exist; build passes.
- [x] M1-6  Seed script: demo teacher + student accounts + enrolled class
         Evidence: supabase/seed.sql exists with demo lesson, questions, and attempt.
         Supabase action: demo auth accounts created manually in Supabase Dashboard (confirmed by user).
         Supabase action: seed.sql must be run in SQL Editor after accounts are created.

**Gate:** `npm run build` passes ✅; teacher and student can sign in and reach their dashboards
(requires Supabase credentials in .env.local).

## Milestone 2 — Lesson Studio
- [x] M2-1  Teacher dashboard shell (sidebar nav, class list, lesson list)
         Evidence: src/app/teacher/dashboard/page.tsx, src/components/teacher/TeacherSidebar.tsx,
         src/app/teacher/layout.tsx exist.
- [x] M2-2  Create class form (name, level, subject)
         Evidence: src/app/teacher/classes/new/page.tsx exists.
- [x] M2-3  Create lesson form (title, subject, level, description, objectives)
         Evidence: src/app/teacher/lessons/new/page.tsx exists.
- [x] M2-4  File upload: TXT paste + TXT/PDF upload → extract text → source_chunks
         Evidence: api/lessons/save-text, api/lessons/process-file, api/storage/upload-url all exist.
         Server-side type (TXT/PDF only) and size (10 MB) limits enforced; path-prefix check
         prevents cross-lesson file access. 13 upload-guard unit tests pass.
- [x] M2-5  Video: YouTube URL + HTTPS link; validation; playback component
         Evidence: LessonWorkspace.tsx saves video_url/video_type; video_type schema covers
         youtube/https_link. MP4 upload deferred per product steering (non-goal this sprint).
- [x] M2-6  Lesson workspace page (all content in one place, draft state)
         Evidence: src/app/teacher/lessons/[id]/LessonWorkspace.tsx exists.

**Gate:** Teacher can create a lesson, add notes and video, see extracted text in DB ✅ (local code verified).

## Milestone 3 — AI + Evidence Engine + Assessment Review
- [x] M3-1  AI adapter (server-only); env-var provider config; Zod output schema
         Evidence: src/lib/ai/adapter.ts exists; imported only from server routes.
- [x] M3-2  `/api/ai/generate` route; generate summary + key concepts + questions
         Evidence: src/app/api/ai/generate/route.ts exists.
         Requires AI_API_KEY in .env.local for live generation; works with seeded data otherwise.
- [x] M3-3  Quote verification; reject unsupported questions; store answer_keys separately
         Evidence: src/lib/ai/verify-quote.ts; answer_keys table in migration with restrictive
         student-deny RLS policy; 9 quote-verify unit tests pass.
- [~] M3-4  Question review UI: delete, view; publish assessment
         Evidence: LessonWorkspace.tsx shows all questions with type/difficulty/quote badges,
         a delete button per question (deleteQuestion function), and a Publish Lesson button.
         Question editing (changing text, options, or answer) is not implemented — delete and
         re-generate is the only correction path.

**Gate:** Teacher can generate, review and publish 5+ verified questions ✅ (local code verified;
live generation requires AI key).

## Milestone 4 — Student Portal + Quiz Engine
- [x] M4-1  Student dashboard: enrolled lesson library
         Evidence: src/app/student/dashboard/page.tsx exists.
- [x] M4-2  Lesson view: video player + notes + summary + key concepts
         Evidence: src/app/student/lessons/[id]/page.tsx exists.
- [x] M4-3  Quiz screen: focused UI, question nav, submit, timed enforcement
         Evidence: src/app/student/quiz/[id]/QuizScreen.tsx — countdown timer, auto-submit on expiry;
         /api/quiz/submit — server-side grace window, 410 for expired, atomic RPC finalization;
         supabase/migrations/006_atomic_quiz_submit.sql — `finalize_attempt_submission()` RPC (claim + write answers + set score in one transaction, SECURITY DEFINER).
         Complete 2026-12-03; migration 006 must be applied in Supabase SQL Editor.
- [x] M4-4  Server-side grading: attempt submission, score_pct, attempt_answers
         Evidence: api/quiz/submit/route.ts exists; grading runs server-side via service-role key;
         answer keys never sent to client; 7 grading unit tests pass; question-ID validation
         prevents foreign-assessment answers.
- [x] M4-5  Results page: score + per-question feedback (teacher-controlled release)
         Evidence: src/app/student/results/[id]/page.tsx exists; release_policy check present.

**Gate:** Student submits quiz; server calculates and stores score; results display ✅ (local code verified).

## Milestone 5 — Learning Gap Radar
- [x] M5-1  `/api/learning-gap` route: concept accuracy from attempt_answers
         Evidence: src/app/api/learning-gap/route.ts exists; runs under authenticated RLS.
- [x] M5-2  Student gap view: bar chart per concept, weak-concept highlights
         Evidence: src/app/student/results/[id]/LearningGapChart.tsx exists; Recharts horizontal bar.
- [x] M5-3  Teacher class-level gap view
         Evidence: src/app/api/teacher/class-gap/route.ts (aggregates concept mastery across all
         students in a class who submitted the assessment, returns weak_student_ids per concept);
         src/lib/quiz/class-mastery.ts (pure aggregation function, testable without Supabase);
         src/app/teacher/classes/[id]/gap/page.tsx (server page verifies ownership, adds demo
         banner when is_demo=true, fetches first published lesson's assessment);
         ClassGapChart.tsx (Recharts bar, shows class mastery %, lists struggling students
         per weak concept). Teacher dashboard now links "View Learning Gap →" per class.
         Route hardened: assessment-to-class mismatch returns 403, not empty data;
         all Supabase query errors checked explicitly and return 500.
         Fix applied 2026-12-03: inverted attemptToStudent map (attempt_id → student_id) before
         passing to aggregateClassMastery — the previous map was keyed student_id → attempt_id,
         so every answer lookup returned undefined and produced empty mastery.
         Tests: 9 unit tests for aggregateClassMastery in class-mastery.test.ts (50/50 pass).
         Build: clean (20 routes).
         Browser verification 2026-12-03: chart renders with 4 concepts from seeded data:
         chlorophyll and light (0%, insufficient data), factors affecting photosynthesis (0%,
         insufficient data), definition of photosynthesis (100%, insufficient data), light
         dependent reactions (100%, sufficient data). Gray bars indicate concepts with only
         1 answer (insufficient_data threshold is 2+).

**Gate:** After seeded attempt, gap view shows concept accuracy correctly — verified in browser
2026-12-03: 4 concepts rendered for seeded class (chlorophyll and light 0%, factors affecting
photosynthesis 0%, definition of photosynthesis 100%, light dependent reactions 100%); 1 student
attempted; demo banner shown; insufficient-data gray bars shown for 3 single-answer concepts.

## Milestone 6 — Polish + Seed + Tests + README
- [x] BLOCKER resolved: RLS mutual recursion (42P17) — migration 005 applied
         Migration 005_fix_rls_recursion.sql applied; dashboards now load correctly.
- [x] M6-1  Seed Photosynthesis lesson + questions + demo attempt
         supabase/seed.sql rewritten to be idempotent AND safe:
           • All PL/pgSQL variables renamed with v_ prefix (v_teacher_id, v_class_id, etc.)
             to eliminate four self-reference bugs where column = column was always true.
           • Every SELECT uses a table alias (c., l., sc., a., q., at., u.) so column
             references and variable references are unambiguous.
           • profiles ON CONFLICT no longer updates role — only full_name is refreshed,
             preserving existing demo account roles.
           • enrollments ON CONFLICT now names the PK columns explicitly.
         scripts/preview-seed-duplicates.mjs: read-only duplicate preview (teacher + student scope):
           • Filters by demo teacher ID, demo class name, is_demo=true lessons, and their assessments/attempts.
           • Each row labelled [KEEP — oldest] or [REMOVE — duplicate] with full lineage.
           • Cascade documentation + commented SELECT/DELETE cleanup SQL.
         Duplicates removed 2026-12-03: ran DELETE questions (5 rows) → DELETE class (cascaded).
         Verification queries confirmed: 1 class, 1 lesson, 1 assessment, 1 attempt (60%) remain.
         Seed is now safe to re-run — it detects and reuses all existing demo records.
- [x] M6-2  Vitest: quote verify, score calc, mastery calc, upload guards, submit validation (36 tests)
         Evidence: 4 test files; `npx vitest run` → 36/36 pass.
- [~] M6-3  Loading/empty/error states on all major screens
         Evidence: loading/error states present on all form-submitting and API-calling client
         components (sign-in, sign-up, create class, create lesson, LessonWorkspace, QuizScreen,
         LearningGapChart). Server-rendered pages (teacher/student dashboards, lesson view, results)
         use Next.js error.tsx fallback; dedicated empty-state UI is minimal on the student dashboard.
- [~] M6-4  Responsive layout: sidebar collapses on mobile
         Evidence: TeacherSidebar.tsx uses md:hidden/md:flex with a mobile header and hamburger menu.
         Student portal has no sidebar; student layout is single-column and responsive by default.
- [x] M6-5  README, .env.example, migration/seed instructions
         Evidence: README.md updated with Windows setup, variable locations, secrets warnings,
         and deployment section. .env.example has inline documentation.
         ⚠ Pending: confirm 10 MB upload limit in Supabase Storage bucket policy (dashboard action).
- [x] M6-6  Kiro hook: pre-commit quality check
         Evidence: .kiro/hooks/quality-check.json exists (manual trigger; runs typecheck + tests).

**Gate:** `npm test` passes ✅ (36/36); `npm run build` clean ✅; README covers setup ✅.

## Security hardening (post-M6, completed)
- [x] RLS on attempts/attempt_answers split into per-operation policies
         Evidence: supabase/migrations/002_restrict_student_rls.sql; run manually in Supabase (confirmed).
         Students cannot UPDATE score_pct, is_correct, status, or submitted_at directly.
- [x] Service-role usage scoped to privileged operations only
         Evidence: student routes (learning-gap, quiz page, results page) use authenticated client
         under RLS; service-role kept only for answer_keys reads, Storage, and grading writes.
- [x] Upload path-prefix and MIME-type validation
         Evidence: src/lib/lessons/upload-guards.ts; enforced in process-file route.
- [x] Role self-assignment closed — verified against live Supabase
         Evidence:
           • Migration 003: trigger hard-codes role='student' on new user creation.
           • Migration 004: profiles_own FOR ALL replaced with profiles_select_own (SELECT)
             and profiles_update_own (UPDATE WITH CHECK using current_user_role() —
             SECURITY DEFINER, avoids 42P17 recursion).
           • Sign-up page no longer sends role in metadata; homepage ?role=teacher link removed.
           • signUpSchema strips role from parsed output (5 unit tests pass).
           • Live RLS check run 2026-12-03 as student@educhimera.demo (anon key):
               Check 1: UPDATE profiles SET role='teacher' → 0 rows / blocked ✅
               Check 2: INSERT INTO profiles role='teacher' → error ✅
               Check 3: UPDATE profiles SET full_name=test → succeeded; restored ✅
           • All 3 checks passed after migration 004 was applied.

## Cut / deferred (out of scope this sprint)
- [x] **Timed quiz enforcement (M4-3)** — complete 2026-12-03 (revised): countdown timer in `QuizScreen`, auto-submit on expiry with blank-fill for unanswered questions; `/api/quiz/submit` server-side deadline enforcement: within 10s grace → grade + mark `submitted` via `finalize_attempt_submission()` RPC; past grace → mark `expired` (score 0, no grading, return 410); **atomic finalization via Postgres RPC** (`supabase/migrations/006_atomic_quiz_submit.sql`): claim + answer-writes + score update in one transaction, preventing concurrent requests from overwriting each other's answer rows; results page accepts both `submitted` and `expired`; 20 expiry regression tests (including RPC atomicity); build clean. **Migration 006 must be applied** in Supabase SQL Editor before the RPC path works in production.
- [x] **Admin AI provider dashboard** — complete (local + migration applied); code at `src/app/admin/ai/`, `src/app/api/admin/ai-settings/`, `src/lib/ai/`. 5 named fixed provider presets (OpenAI, 1min.ai, Gemini, Mistral, Anthropic); custom endpoints disabled (hostname-string SSRF check insufficient without DNS resolution at connection time). AES-256-GCM encrypted credentials; atomic `save_and_activate_ai_config()` RPC (upsert + optional activation + accurate audit in one transaction; credential validated before any DML using SELECT FOR UPDATE; `RAISE EXCEPTION 'no_credential'` aborts cleanly; audit records `v_final_active` — actual `is_active` after all writes — not `v_activated` the request flag); `delete_ai_config_with_audit()` RPC; audit-first test-connection (intent record written before billable call; provider call aborted on audit failure); same-origin + admin-role guards on all mutation routes; `isSameOrigin` validates full origin including scheme (http on non-localhost rejected); checkbox relabelled "Activate on save" (unidirectional — only activates, never deactivates). 53/53 focused tests, 231/231 full suite, lint 0, typecheck 0, build clean with class-gap dynamic-server note. **Migration 007 applied to hosted Supabase 2026-12-03.** **Remaining owner gates:** (a) run owner-promotion SQL to grant admin role to chosen account; (b) add `AI_CONFIG_ENCRYPTION_KEY` to `.env.local`/production env; (c) enter real vendor credentials through `/admin/ai`. **SQL rollback not live-verified** — no local Postgres in test env; rollback guarantee: `RAISE EXCEPTION` in PL/pgSQL unconditionally aborts the current transaction. Browser/provider verification remains pending.
- [ ] Targeted revision question generation from weak concepts
- [x] **Student dashboard empty state (M6-3)** — complete 2026-12-03: improved with enrollment instructions; teacher dashboard and class-gap loading/error states added
- [ ] Playwright e2e tests
- [ ] DOCX support
- [ ] MP4 upload (storage handling and size limits not yet implemented)
- [ ] Demo Mode without Supabase credentials (NEXT_PUBLIC_DEMO_MODE variable exists in .env.example
      but is not read by any code — Supabase is always required; no-credentials path not implemented)

