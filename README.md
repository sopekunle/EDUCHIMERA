# EduChimera

> **One lesson. Limitless learning.**

AI-assisted learning platform for Nigerian secondary schools (JSS1–SS3).  
Built for the **Kiroween 2026 Hackathon** — Frankenstein category.

---

## What it does

**Core loop: Teach → Learn → Assess → Diagnose → Revise**

| Role | What they can do |
|---|---|
| **Teacher** | Create classes and lessons; paste or upload notes (TXT/PDF); add YouTube/HTTPS video; trigger AI to generate 5–10 source-grounded questions; review/edit questions; publish |
| **Student** | View published lessons; watch video; read notes; take a quiz; receive a server-calculated score; see per-concept Learning Gap analysis |

**Evidence Engine:** Every AI question carries a supporting quote verified against the source text. Unsupported questions are rejected automatically.

**Learning Gap Radar:** Concept-level accuracy from real answers. Weak concepts flagged for revision.

---

## Live demo

**[https://educhimera-private.netlify.app](https://educhimera-private.netlify.app)**

| Role | Email | Password |
|---|---|---|
| Teacher | `teacher@educhimera.demo` | `Demo1234!` |
| Student | `student@educhimera.demo` | `Demo1234!` |

---

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Teacher | `teacher@educhimera.demo` | `Demo1234!` |
| Student | `student@educhimera.demo` | `Demo1234!` |

The seed includes a complete **SS1 Biology — Photosynthesis in Plants** lesson with 5 verified questions and a seeded student attempt. All demo content is clearly labelled with a 🧪 badge.

---

## Setup

### Prerequisites
- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works) — already created for the demo
- An OpenAI-compatible AI endpoint (**optional** — only needed for live question generation)

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

**On Windows**, copy the template to create your local secrets file:

```cmd
copy .env.example .env.local
```

Then open `.env.local` in a text editor and fill in the values below.  
`.env.local` is listed in `.gitignore` — it must never be committed, shared, or pasted into chat.

#### Supabase variables

Find these in your Supabase project: **Dashboard → Settings → API**.

| Variable | Where to find it | Visible to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | "Project URL" | Yes (safe — routing info only) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | "Project API keys → anon / public" | Yes (safe — RLS enforced) |
| `SUPABASE_SERVICE_ROLE_KEY` | "Project API keys → service_role" | **No — server-only** |

> ⚠ **`SUPABASE_SERVICE_ROLE_KEY` bypasses Row-Level Security.**
> Keep it out of any `NEXT_PUBLIC_` variable, client component, screenshot, Git commit, or chat message.
> It belongs only in `.env.local` locally and in your host's server-side environment variables on deployment.

#### AI variables

AI provider credentials are configured through the app's **Admin UI** at `/admin/ai` (teacher account with admin role required). The admin panel stores credentials encrypted in the database using `AI_CONFIG_ENCRYPTION_KEY`.

| Variable | Purpose |
|---|---|
| `AI_CONFIG_ENCRYPTION_KEY` | **Required.** AES-256-GCM key for encrypting AI credentials in the database. Generate with: `openssl rand -hex 32` |

The following variables are **optional fallbacks** used only if no active admin AI config exists in the database:

| Variable | Value |
|---|---|
| `AI_PROVIDER` | `openai` or `cloudflare` |
| `AI_BASE_URL` | Base URL of any OpenAI-compatible endpoint |
| `AI_API_KEY` | Your API key — **server-only, never `NEXT_PUBLIC_`** |
| `AI_MODEL` | Model name, e.g. `gpt-4o-mini` |

### 3. Set up Supabase

**Create the storage bucket** in Supabase Dashboard → Storage → New bucket:
- Name: `lesson-files`
- Public: **off** (private)

**Run the database migrations** in Supabase Dashboard → SQL Editor, in order:

```sql
-- 1. Paste the contents of supabase/migrations/001_init.sql
-- 2. Paste the contents of supabase/migrations/002_restrict_student_rls.sql
-- 3. Paste the contents of supabase/migrations/003_secure_role_assignment.sql
-- 4. Paste the contents of supabase/migrations/004_fix_profiles_rls.sql
-- 5. Paste the contents of supabase/migrations/005_fix_rls_recursion.sql
-- 6. Paste the contents of supabase/migrations/006_atomic_quiz_submit.sql
-- 7. Paste the contents of supabase/migrations/007_ai_provider_admin.sql
-- 8. Paste the contents of supabase/migrations/008_fix_source_chunk_fk.sql
-- 9. Paste the contents of supabase/migrations/009_lesson_active_file.sql
-- 10. Paste the contents of supabase/migrations/010_question_versioning.sql
-- 11. Paste the contents of supabase/migrations/011_attempt_question_versioning.sql
```

**Create the demo auth accounts** in Supabase Dashboard → Authentication → Users:
- `teacher@educhimera.demo` / `Demo1234!`
- `student@educhimera.demo` / `Demo1234!`

**Run the seed** (demo lesson and seeded attempt) in SQL Editor after the accounts exist:

```sql
-- Paste the contents of supabase/seed.sql
```

> ⚠ **Pending:** confirm the `lesson-files` bucket enforces a 10 MB upload limit in Supabase Dashboard → Storage → Policies. The server also enforces this limit, but a bucket-level policy adds a second layer.

### 4. Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## Deployment

Set environment variables server-side on your hosting platform — not in source code.  
The exact UI differs by platform; look for "Environment variables" or "Secrets" in your project settings.

**Variables required on the server:**

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Can also be a build-time variable |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Can also be a build-time variable |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only; mark as secret/sensitive |
| `AI_BASE_URL` | Server-only |
| `AI_API_KEY` | Server-only; mark as secret/sensitive |
| `AI_MODEL` | Server-only |

> Do not set `SUPABASE_SERVICE_ROLE_KEY` or `AI_API_KEY` as `NEXT_PUBLIC_` variables on any platform — they would be bundled into the client JavaScript and visible to anyone who inspects the page.

---

## Running tests

```bash
npm test
```

36 unit tests covering: score calculation, concept mastery, quote verification, chunk indexing, answer-set validation, and upload path/type guards.

## Type-check

```bash
npm run typecheck
```

---

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 14 App Router + TypeScript strict |
| Styling | Tailwind CSS (custom navy/indigo/teal brand) |
| Auth + DB + Storage | Supabase (Postgres, Auth, private Storage) |
| AI | Server-only adapter (OpenAI-compatible) |
| Validation | Zod |
| PDF extraction | pdf-parse (server-side, text PDFs only) |
| Charts | Recharts |
| Tests | Vitest |

---

## Architecture highlights

- **Answer keys never reach student clients.** Stored in a separate `answer_keys` table with RLS denying the student role. Server grading uses service-role key only.
- **Role enforcement is server-side first.** Every API route and server action checks `profiles.role` before RLS.
- **File uploads bypass serverless functions.** Client receives a signed upload URL and uploads direct to Supabase Storage.
- **Quote verification is mandatory.** AI questions with unverifiable quotes are silently dropped before storage.
- **Demo content is seeded.** The seed inserts a complete SS1 Biology lesson with 5 verified questions and a student attempt, clearly labelled for demo purposes. `NEXT_PUBLIC_DEMO_MODE` is defined in `.env.example` but not implemented — it does not control any runtime behaviour.

---

## Known limitations

- PDF support requires selectable text (no OCR for scanned documents)
- DOCX not supported (defer)
- Video transcription not implemented; AI analyzes text only
- No timer enforcement on quiz (duration_mins is stored but not enforced client-side in this MVP)
- Targeted revision question generation (re-generating questions for weak concepts) is planned but not in this MVP
- No public self-registration flow (use the seeded demo accounts)
- `NEXT_PUBLIC_DEMO_MODE` variable exists in `.env.example` but is not read by any code — no-credentials demo mode is not implemented

---

## Kiro usage (Kiroween 2026)

Built end-to-end using **Kiro** — an AI-powered IDE — over a 72-hour hackathon sprint.

### How Kiro was used

- **Spec-driven development** — the entire product was designed in `.kiro/specs/educhimera-mvp/` before a line of code was written. Requirements, component design, and task breakdown all lived there.
- **Steering documents** — `.kiro/steering/` shaped every code decision: `product.md` defined the educational mission, `technical.md` enforced Next.js 14 App Router + Supabase patterns, `security.md` mandated RLS, server-only keys, and no client-side secrets.
- **Agent hooks** — `.kiro/hooks/quality-check.json` ran typecheck + full test suite automatically on every save, catching regressions before they accumulated.
- **Agentic implementation** — Kiro's agent wrote migrations, API routes, RLS policies, React components, and tests iteratively. The agent fixed its own bugs using test output and type errors as feedback loops.
- **MCP integration** — Supabase MCP server (`com.supabase/mcp`) connected Kiro directly to the live database to run migrations, verify schema, and check RLS policies without leaving the IDE.
- **Multi-session orchestration** — Kiro Crew managed context across 15+ sessions over the hackathon, maintaining a shared memory of decisions, bugs fixed, and outstanding work.

### Kiro artifacts in this repository

| Path | Contents |
|---|---|
| `.kiro/specs/educhimera-mvp/requirements.md` | Full product requirements |
| `.kiro/specs/educhimera-mvp/design.md` | Component and data model design |
| `.kiro/specs/educhimera-mvp/tasks.md` | Implementation task breakdown with status |
| `.kiro/steering/product.md` | Product mission and constraints |
| `.kiro/steering/technical.md` | Technical stack rules and patterns |
| `.kiro/steering/security.md` | Security requirements and policy |
| `.kiro/hooks/quality-check.json` | Pre-save quality gate hook |

---

## Kiro usage

Developed with Kiro's spec-driven workflow:
- `.kiro/specs/educhimera-mvp/` — requirements, design, tasks
- `.kiro/steering/` — product, technical, security steering documents
- `.kiro/hooks/quality-check.json` — manual quality-gate hook (typecheck + tests)

See `docs/kiro-development.md` for a development log.

---

## License

MIT
