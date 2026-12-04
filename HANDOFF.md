# EduChimera — Handoff Notes

## Status: M1-M6 Delivered

24-hour MVP build for EduChimera, an AI-assisted learning platform for Nigerian secondary schools. Core milestones M1-M6 delivered: Next.js app, Supabase DB with RLS, teacher/student dashboards, AI question generation with quote verification, quiz grading, learning gap analysis (including M5-3 teacher class-level gap view, verified working in browser 2026-12-03). Security hardened, seed idempotent, duplicates removed. Some polish items remain partial (M3-4 question editing, M6-3/M6-4 loading states and responsive layout).

## M5-3 Class Gap View — Working

Teacher class-level gap view now renders correctly. Browser verification 2026-12-03:

**Live Supabase data (seeded):**
- 1 enrolled student (`student@educhimera.demo`)
- 5 questions in assessment `d4e853c4`
- 1 submitted attempt (`570e3f63`, 60% score, 3/5 correct)
- 5 `attempt_answers` rows (3 correct, 2 wrong)

**Concept distribution in seeded data:**
The 5 questions map to 4 distinct concepts:
- `light-dependent-reactions`: 2 questions (both correct → 100% mastery, sufficient data)
- `definition-of-photosynthesis`: 1 question (correct → 100% mastery, insufficient data — gray bar)
- `chlorophyll-and-light`: 1 question (wrong → 0% mastery, insufficient data — gray bar)
- `factors-affecting-photosynthesis`: 1 question (wrong → 0% mastery, insufficient data — gray bar)

**Chart rendering:**
- 4 bars displayed: chlorophyll and light (0%), factors affecting photosynthesis (0%), definition of photosynthesis (100%), light dependent reactions (100%)
- Bars for single-answer concepts shown in gray (insufficient data indicator; threshold is 2+ answers per concept)
- Demo banner shown: "Sample data — this class and lesson are seeded demo content."
- No weak students listed: the only concept with sufficient data (light dependent reactions) is at 100%, so no concept meets both conditions (sufficient data AND mastery < 60%)

**Root cause of previous empty response (fixed 2026-12-03):**
- Route passed `latestAttempts` (a `student_id → attempt_id` map) to `aggregateClassMastery()`
- Function expects `attemptToStudent` (`attempt_id → student_id`)
- Every `attemptToStudent.get(ans.attempt_id)` returned `undefined`, so all answers were silently skipped
- Fixed by inverting the map before passing: `attemptToStudent.set(attemptId, studentId)`
- Also fixed `.env.local`: removed `your-` prefix from `SUPABASE_SERVICE_ROLE_KEY`

## Demo Data IDs (Seeded)
- **Teacher**: `ccae3aa1-8527-4c13-88cf-b76043ced135` (`teacher@educhimera.demo` / `Demo123!`)
- **Student**: `4012877c-82e8-4ff9-89ef-87202e097510` (`student@educhimera.demo` / `Demo123!`)
- **Class**: `e77a633b-ed0c-4d42-ab5e-a35f7387f022` (SS1 Biology — Set A)
- **Lesson**: `f8a2ce59-d2cb-481f-bdc7-30a98ecf435b` (Photosynthesis in Plants)
- **Assessment**: `d4e853c4-0613-4927-83b6-3eef405f6e4a` (5 questions, generated from lesson)
- **Attempt**: `570e3f63-40d4-4499-9c99-caebdac134d9` (student submitted, 60% score, 3/5 correct)

## Architecture

### Stack
- Next.js 14 App Router, TypeScript strict, Tailwind CSS
- Lucide React icons, Recharts for charts
- Supabase (Postgres + Auth + Storage + RLS)
- pdf-parse (server-side text extraction, no OCR)
- Zod (all API inputs + AI outputs validated)
- Vitest (50/50 tests passing)

### Key Security Rules
1. **Role enforcement**: `profiles.role` checked server-side + RLS second layer
2. **Answer keys protected**: RLS `USING (false)` for student role, service-role reads only
3. **Storage private**: signed URLs (1h expiry), teacher ownership verified before upload URL issued
4. **AI quote verification**: mandatory; unverified questions dropped

### Directory Layout
```
src/
  app/
    (auth)/          # sign-in, sign-up
    (teacher)/       # teacher dashboard, classes, lessons, assessments
    (student)/       # student portal, assessments, learning gap
    api/             # route handlers (AI, storage, grading, teacher/class-gap)
  components/        # shared UI
  lib/
    supabase/        # browser + server helpers (createClient, createServiceClient)
    ai/              # AI adapter (server-only)
    validation/      # Zod schemas
    quiz/            # grading, mastery calc, class-mastery.ts (pure aggregation)
  types/             # shared TypeScript types
supabase/
  migrations/        # 001_initial_schema.sql, 002_restrict_student_rls.sql
  seed.sql           # idempotent demo data seed
```

### RLS Policies Verified Present (Live Supabase)
**On `attempt_answers` table:**
1. `attempt_answers_student_insert` (INSERT for students)
2. `attempt_answers_student_select` (SELECT for students, own attempts only)
3. `attempt_answers_teacher_view` (SELECT with JOIN chain: attempts → assessments → lessons → classes.teacher_id)

**Note:** Policy #3 has multi-join chain that wasn't resolving correctly for teacher session using authenticated client. Switched to service-role client after ownership verification.

## Recent Changes (Last Session — 2026-12-03)

**M5-3 teacher class-level gap view:**
1. Created `/api/teacher/class-gap` route — aggregates concept mastery across all students in a class who submitted the assessment
2. Created `src/lib/quiz/class-mastery.ts` — pure aggregation function (unit testable, no Supabase dependency)
3. Created gap page — `src/app/teacher/classes/[id]/gap/page.tsx` + `ClassGapChart.tsx` Recharts component
4. Added 9 unit tests for `aggregateClassMastery()` function (all passing)
5. Fixed service-role read — step 6 of class-gap route uses `createServiceClient()` for `attempt_answers` query (teacher ownership + assessment-to-class already verified; RLS policy multi-join chain doesn't resolve reliably for teacher session)
6. Fixed map inversion bug — inverted `attemptToStudent` map before passing to aggregation function (was keyed `student_id → attempt_id`, needed `attempt_id → student_id`)
7. Fixed `.env.local` — removed `your-` prefix from `SUPABASE_SERVICE_ROLE_KEY`
8. Added server logging — console logs for enrollments, questions, attempts, attempt_answers row counts (all return expected values: 1, 5, 1, 5)
9. Browser verification — chart renders 4 concepts from seeded data with correct mastery percentages

**M6-3 loading/error states:**
10. Added loading skeletons (animated pulse + spinner) and error boundaries to teacher dashboard and class-gap page
11. Improved student dashboard empty state with enrolment instructions
12. Browser-verified successful page loads 2026-12-03 (teacher dashboard and class-gap chart both load, demo banner visible, API returns 200 OK); error boundary paths not browser-tested

**M3-4 question editing (this session — 2026-12-03):**
13. Created `GET /api/questions/[id]` — returns correct answer (resolved from bare key to full option) for teacher only after ownership check; direct service-role query on `answer_keys` bypasses PostgREST nested-select RLS issue
14. Created `PATCH /api/questions/[id]` — validates edit with `validateQuestionEdit()`, ensures correct answer is one of final options, converts full option to bare key for storage
15. Added `src/lib/quiz/question-edit.ts` — pure functions: `validateQuestionEdit` (answer-in-options rule), `resolveKeyToOption` (bare key → full option), `resolveOptionToKey` (full option → bare key)
16. Added inline edit UI in `LessonWorkspace.tsx` — pencil icon opens form pre-populated with question text, options, correct answer (fetched from API), concept, difficulty; fail-closed on GET failure (no fallback); Save/Cancel controls
17. Added 26 unit tests for validation logic, key/option resolution, and round-trip flow
18. Browser-verified 2026-12-03: saved question-text change, option change, and correct-answer change (B→C→B); original data restored and confirmed via page/API; Cancel closed form without saving
19. Total tests: 72 passing (61 prior + 11 new question-edit tests → corrected to 72 after adding 4 missing-answer-key regression tests)

## Admin AI Provider Dashboard (added 2026-12-03)

**Overview:** Protected admin dashboard to configure the AI provider used for question generation. Admin role is owner-promoted via SQL only; public signup cannot self-promote.

**Migration required (DO NOT apply without owner review):**
- `supabase/migrations/007_ai_provider_admin.sql` — widens `profiles.role` to include `'admin'`, creates `ai_provider_configs` and `ai_config_audit` tables with deny-by-default RLS.
- Owner promotion: after applying 007, run `UPDATE profiles SET role = 'admin' WHERE id = '<USER_UUID>';` in the Supabase SQL Editor. Only the owner runs this. The developer never chooses or promotes accounts.

**Supported providers (5 fixed named presets; custom endpoints disabled):**
| Provider | Protocol | Base URL |
|---|---|---|
| OpenAI API | OpenAI-compatible | `https://api.openai.com/v1` |
| 1min.ai | OpenAI-compatible | `https://api.1min.ai/openai/v1` |
| Google Gemini API | OpenAI-compatible | `https://generativelanguage.googleapis.com/v1beta/openai` |
| Mistral API | OpenAI-compatible | `https://api.mistral.ai/openai/v1` |
| Anthropic Claude API | Anthropic Messages | `https://api.anthropic.com/v1` |

Custom (arbitrary) endpoints are disabled: DNS resolution cannot be performed before the HTTP connection is made, so hostname-string SSRF checks are insufficient to prevent rebinding attacks. Re-enable only when protection is bound to the actual outbound connection.

**Security design:**
- Credentials stored as AES-256-GCM ciphertext; master key in `AI_CONFIG_ENCRYPTION_KEY` env var (32 bytes hex). Never logged, never returned in GET responses.
- Dashboard shows only "Key saved" (never the key or any ciphertext).
- RLS deny-by-default on both tables; only service-role reads/writes after `requireAdmin()` check.
- SSRF guard on custom URLs: HTTPS required; loopback, RFC 1918, link-local, multicast blocked.
- No silent provider failover: active config failure propagates to caller.
- Audit log records admin user ID, action, and safe metadata — no credentials.
- OpenAI key label explicitly says "API key (not a ChatGPT password)".
- Test connection sends a minimal synthetic prompt; never returns or logs credentials or upstream response body.

**Active config vs. env fallback:**
- When a database config is marked `is_active`, it is used exclusively.
- When no active config exists, `AI_BASE_URL` / `AI_API_KEY` / `AI_MODEL` env vars are used (dev/legacy path, OpenAI-compatible only).
- If the active config fails, the error propagates — no silent fallback to env vars.

**Files added:**
- `supabase/migrations/007_ai_provider_admin.sql`
- `src/lib/auth/require-admin.ts`
- `src/lib/ai/credentials.ts`
- `src/lib/ai/adapter.ts` (modified — now loads from DB config)
- `src/lib/ai/providers/presets.ts`
- `src/lib/ai/providers/endpoint-validator.ts`
- `src/lib/ai/providers/openai-transport.ts`
- `src/lib/ai/providers/anthropic-transport.ts`
- `src/app/admin/layout.tsx`
- `src/app/admin/ai/page.tsx`
- `src/app/admin/ai/AISettingsForm.tsx`
- `src/app/api/admin/ai-settings/route.ts` (GET/PUT/DELETE)
- `src/app/api/admin/ai-settings/test-connection/route.ts`
- `src/test/admin-auth.test.ts` (7 tests)
- `src/test/credentials.test.ts` (12 tests)
- `src/test/ai-providers.test.ts` (31 tests)
- `.env.example` (updated)

**Checks run 2026-12-03:**
- Focused: 50/50 (admin-auth + credentials + ai-providers)
- Full suite: 178/178 (13 test files)
- Lint: 0 errors
- Typecheck: 0 errors
- Build: clean (23 routes)

**Local checks (this round):**
- Focused (admin-settings.test.ts): ✅ 53/53
- Full suite: ✅ 231/231 (14 test files)
- Typecheck: ✅ 0 errors
- Lint: ✅ 0 errors
- Build: ✅ clean (25 routes); `/api/teacher/class-gap` logs "Dynamic server usage: couldn't be rendered statically because it used request.url" at build time — this is an informational note only, the route is marked `ƒ (Dynamic)` and works correctly at runtime
- Hosted/browser/provider verification: not performed; owner-side steps remain

**Transaction bug fixed (fifth pass):**
The previous `save_and_activate_ai_config()` used `RETURN jsonb_build_object('ok', false, ...)` on the no-credential branch. A PL/pgSQL `RETURN` does not roll back prior DML, so the config INSERT/UPDATE committed while the audit row was skipped. Fix:
1. Credential existence is now validated **before any DML** using `SELECT ... FOR UPDATE` (UPDATE path: locks the existing row and reads its current key; INSERT path: checks `p_encrypted_key IS NOT NULL`). No write has occurred if validation fails here.
2. A belt-and-suspenders `SELECT ... FOR UPDATE` after the upsert re-verifies the final row state.
3. Both refusal sites use `RAISE EXCEPTION 'no_credential'` — not `RETURN` — which unconditionally aborts the Postgres transaction, rolling back any prior writes in the same call.
4. The route now maps `saveErr.message.includes('no_credential')` to HTTP 400. The dead `{ok:false}` branch in the route was removed.
5. Test updated: `no_credential` case mocks an error response (not a data response), confirms route returns 400 and the error message contains "no API key". Explicit comment states SQL rollback is not verified in-process (no local Postgres) with the reason the guarantee holds (RAISE EXCEPTION always aborts).

**Migration 007 status:** ✅ Applied to hosted Supabase 2026-12-03 (owner-confirmed).

**Audit mismatch fixed (sixth pass, 2026-12-03):**
When editing the active config with `p_activate = FALSE`, `v_activated` was always `FALSE`, so the audit recorded `is_active: false` while the row remained active. Fix: after all DML, the function reads the row's actual `is_active` into `v_final_active` and uses that for the audit. The audit now reflects what is in the database, not what was requested.

Checkbox label updated from "Set as active provider" to "Activate on save (makes this the active provider for question generation)" — matches the unidirectional semantics: the checkbox only triggers activation, never deactivation. An existing active config remains active when edited without checking the box.

Stale comment in `src/test/admin-settings.test.ts` corrected: removed "any exception or early RETURN before the COMMIT rolls back all DML" (a plain `RETURN` does not roll back); replaced with accurate statement that only `RAISE EXCEPTION` aborts the transaction.

**Not yet done / owner actions required:**
- ~~Apply migration 007 to hosted Supabase~~ ✅ Done 2026-12-03
- Run promotion SQL for chosen admin account (owner only, never the developer)
- Set `AI_CONFIG_ENCRYPTION_KEY` in `.env.local` / production environment
- Enter real vendor credentials through the admin dashboard
- Browser acceptance: admin page, test connection with real key, teacher generation through dashboard config
- Late-timeout 410 path not browser-tested (noted in M4-3 entry)



**Outstanding items (not blockers for MVP):**
1. ✅ **M3-4: Question editing** — complete (see above)
2. ✅ **M4-3: Quiz timer enforcement** — complete. `QuizScreen` displays countdown when `settings.duration_mins` is set; auto-submits on expiry with blanks for unanswered questions. `/api/quiz/submit` enforces server-side deadline using `started_at` + `duration_mins`:
   - Within 10s grace: grade normally, mark `submitted`, return 200
   - Past grace: mark `expired` (score 0, no grading), return 410 — results page renders expired banner
   - **Atomic finalization via RPC**: `supabase/migrations/006_atomic_quiz_submit.sql` creates `finalize_attempt_submission()` — a SECURITY DEFINER Postgres function that claims the attempt (`UPDATE WHERE status='in_progress'`), writes `attempt_answers`, and sets `score_pct` in one transaction. Only the first concurrent request claims the attempt; all others receive `{success: false, error: 'already_finalized'}` and write no answer rows, preventing winner/loser answer-payload races. **EXECUTE granted to `service_role` only** — `authenticated` and `anon` are explicitly revoked so signed-in users cannot call the function directly via PostgREST with forged inputs. The API route checks attempt ownership (RLS + explicit `student_id` comparison) before invoking the RPC.
   - Route calls `service.rpc('finalize_attempt_submission', {...})` for the normal (on-time) path; expired path uses a direct guarded UPDATE as before
   - **Demo banner fix 2026-12-03**: `is_demo` belongs to the lesson, not the attempt. The page cannot distinguish a pre-seeded attempt from a real student submission (the seeded attempt's `student_id` matches the demo account, so account ownership does not prove provenance). Banner copy is now neutral: "Demo lesson — this lesson uses seeded sample content." — makes no claim about whether the student took the quiz. Provenance tracking (seeded vs. live submission) would require a migration to add a field to `attempts`; not implemented. Regression test in `src/test/results-banner.test.ts` (8 tests) covers the pre-seeded case, a real submission on a demo lesson, and guards against copy that claims provenance in either direction.
   - UI handles 409 and 410 identically: navigate to `/student/results/[id]`
   - Results page accepts `submitted` and `expired` as terminal states; `in_progress` redirects to quiz
   - Pure timer logic in `src/lib/quiz/timer.ts`; expiry + RPC regression in `src/test/timer-expiry.test.ts` (20 tests covering grace window, late path, concurrent guard, RPC atomicity, unanswered questions). **Browser-verified 2026-12-03**: 1-minute test assessment on live Supabase; countdown reached zero, UI showed "Time up", auto-submitted, `/api/quiz/submit` returned HTTP 200, results page showed 0% (0/1), attempt saved as `submitted` with blank answer. **Not browser-tested**: a request arriving more than 10 seconds past the grace period (the 410 expired path).
3. **M6-4: Responsive layout** — complete: responsive padding (`p-4 sm:p-6`) on all dashboard/lesson/results pages; `ClassGapChart` wrapped in horizontal scroll container (`overflow-x-auto`, `min-w-[480px]`) on small screens so Y-axis labels don't crush bars; `QuizScreen` header padding reduced on mobile (`px-4 sm:px-6`), question navigator capped at `max-h-32 overflow-y-auto` for many-question quizzes; teacher sidebar hamburger menu and student top nav already responsive. Typecheck clean; full build deferred (memory tight).
4. ✅ **Storage bucket 10 MB limit** — configured 2026-12-03 via SQL: `storage.buckets` row for `lesson-files` set to `file_size_limit=10485760` (10 MB), `allowed_mime_types=['text/plain', 'application/pdf']`. 0 storage policies is intentional: the bucket is private (`public=false`), uploads use server-created signed URLs after ownership verification, so no RLS policies are needed. **Code-level limitation**: `/api/storage/upload-url` checks `file_size` from the request body (client-supplied, can be falsified); `/api/lessons/process-file` checks the actual downloaded blob size after upload. So a falsified size passes the first gate, writes to storage, then fails at processing. The bucket limit now rejects the upload itself.
5. **Demo Mode without Supabase** — `NEXT_PUBLIC_DEMO_MODE` variable exists in `.env.example` but is not read by any code; no-credentials path not implemented
6. **Deferred:** MP4 upload (UI tab removed — was showing a non-functional file input; YouTube and HTTPS link remain), DOCX support, targeted revision-question generation, Playwright e2e tests

**Production items (out of scope for hackathon MVP):**
- Deployment, monitoring, error tracking
- Real AI credentials (OpenAI or compatible endpoint)
- Public self-registration flow

## Running the Project
```bash
# Install dependencies
npm install

# Set up environment variables (.env.local)
# Required: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
# Optional (for live AI): AI_PROVIDER, AI_BASE_URL, AI_API_KEY, AI_MODEL
# See README.md for detailed setup instructions and .env.example for template

# Run database migrations in Supabase SQL Editor (in order):
# 001_init.sql, 002_restrict_student_rls.sql, 003_secure_role_assignment.sql,
# 004_fix_profiles_rls.sql, 005_fix_rls_recursion.sql, 006_atomic_quiz_submit.sql,
# 007_ai_provider_admin.sql (required for admin AI dashboard)

# Create demo auth accounts in Supabase Dashboard → Authentication → Users:
# teacher@educhimera.demo / Demo123!, student@educhimera.demo / Demo123!

# Run seed in Supabase SQL Editor (after accounts exist):
# supabase/seed.sql

# Run dev server
npm run dev

# Run tests
npm test

# Run lint
npm run lint

# Build for production
npm run build
```

## Supabase Setup
- **Project URL**: in `.env.local` as `NEXT_PUBLIC_SUPABASE_URL`
- **Anon key**: in `.env.local` as `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- **Service role key**: in `.env.local` as `SUPABASE_SERVICE_ROLE_KEY`
- **Migrations**: 7 files (001–007) in `supabase/migrations/`; all applied to hosted Supabase; 006 creates `finalize_attempt_submission()` RPC for atomic quiz submission; 007 creates `save_and_activate_ai_config()`, `delete_ai_config_with_audit()`, `activate_ai_config()`, widens `profiles.role` to include `'admin'`
- **Admin env var**: `AI_CONFIG_ENCRYPTION_KEY` (32 hex bytes) required for credential encryption; generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- **Storage bucket**: `lesson-files` (private, `public=false`); `file_size_limit=10485760` (10 MB), `allowed_mime_types=['text/plain','application/pdf']` — set 2026-12-03 via SQL. No RLS policies needed: private bucket + server-created signed URLs handle access control. 0 policies is correct.
- **MCP**: Supabase MCP server (`com.supabase/mcp`) connected in Kiro Crew for direct SQL queries

## Test Credentials
- **Teacher**: `teacher@educhimera.demo` / `Demo123!`
- **Student**: `student@educhimera.demo` / `Demo123!`

## Files Modified (Last Session)
- `src/app/api/teacher/class-gap/route.ts` — added service-role client for step 6, added console logs
- `src/lib/quiz/class-mastery.ts` — created (pure aggregation logic)
- `src/app/teacher/classes/[id]/gap/page.tsx` — created (gap page)
- `src/app/teacher/classes/[id]/gap/ClassGapChart.tsx` — created (Recharts bar chart)
- `src/app/teacher/dashboard/page.tsx` — added "View Learning Gap →" link per class card
- `src/test/class-mastery.test.ts` — created (9 unit tests)
- `src/types/index.ts` — added `weak_student_ids?: string[]` to `ConceptMastery`

## Known Working Features
- ✅ Teacher sign-up, sign-in, dashboard
- ✅ Student sign-up, sign-in, portal
- ✅ Teacher creates classes, lessons (text/PDF/video upload)
- ✅ AI generates 5 questions per assessment with quote verification
- ✅ Student takes quiz, submits, sees score and individual gap
- ✅ Grading with mastery calculation (3+ correct = mastered concept)
- ✅ All RLS policies active and verified in live DB (migrations 001–005 applied)
- ✅ Idempotent seed (runs multiple times safely)
- ✅ 50/50 tests passing, lint clean, build passes (20 routes)
- ✅ Teacher class-level gap view renders chart with concept mastery (verified in browser 2026-12-03)
- ✅ M3-4: question editing — inline edit form with text/options/correct-answer fields; validation ensures answer-in-options; browser-verified 2026-12-03 (saved changes, restored original, Cancel without save)
- ✅ M4-3: quiz timer — countdown displayed, auto-submit on expiry, server-side deadline enforcement (grace window + atomic `WHERE status='in_progress'` guard), expired attempts show results page with 0% banner; 114 tests passing; browser verification deferred

## Outstanding
- 🔧 M6-4: responsive layout — partial
- 🔧 Storage bucket 10 MB limit — needs confirmation in Supabase Dashboard
- ❌ Demo Mode without Supabase credentials — not implemented (variable defined but unused)
- ⏭ Deferred: MP4 upload, DOCX support, targeted revision-question generation, Playwright e2e tests
