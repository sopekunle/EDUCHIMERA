# 07 — Kiro Crew's Reported Plan & Latest Approval

**Source:** Kiro Crew response pasted by the user in the conversation.  
**Status timestamp:** Last known conversation checkpoint, 2 December 2026.  
**Verification:** This is a record of what Kiro Crew reported; ChatGPT has not independently inspected the local repository.

## 1. Kiro Crew's reported workspace state

Kiro Crew said:
- `.kiro/specs/educhimera-mvp/` contained `requirements.md`, `design.md`, and `tasks.md`.
- `.kiro/steering/` contained `product.md`, `technical.md`, and `security.md`.
- “Everything else is empty.”
- It proposed working in `c:\Users\Goodm\Downloads\EDUCHIMERA`.

Verify all paths and file contents in the actual repository before relying on this report.

## 2. Proposed architecture from Kiro Crew

```text
Next.js 14 App Router
  ├── Server Actions / Route Handlers
  │     ├── Supabase Postgres (RLS)
  │     ├── Supabase Storage (private, signed URLs)
  │     └── AI Adapter → OpenAI-compatible endpoint
  └── Client Components
        └── Must not see answer keys or secrets
```

Kiro Crew's plan:
- One Next.js/Vercel-deployable repo.
- No microservices.
- No external queues.
- One database and one storage project.
- AI key and service-role key server-side only.
- Supabase for database, auth, and storage once credentials are available.

## 3. Proposed milestones

| Milestone | Name | Kiro Crew's stated completion criteria |
|---|---|---|
| M1 | Foundation | Build clean; teacher and student can sign in; role stored server-side |
| M2 | Lesson Studio | Teacher creates lesson, pastes/uploads notes, adds video; extracted text in DB |
| M3 | AI + Evidence | Teacher triggers generation; 5+ verified questions saved; answer keys separate; teacher can publish |
| M4 | Student + Quiz | Student views lesson, submits quiz, server calculates score, results display |
| M5 | Learning Gap | Concept accuracy correct from seeded attempt; gap chart renders |
| M6 | Polish + Tests | Seed data works; 5+ Vitest tests pass; build clean; README done |

## 4. Kiro Crew's proposed stack and decisions

- Next.js 14 App Router.
- TypeScript strict.
- Tailwind.
- Supabase Postgres/Auth/private Storage.
- `pdf-parse` for text-based PDF extraction; no OCR.
- DOCX deferred.
- Email/password auth.
- AI output as Zod-validated JSON, retry once on malformed output.
- YouTube embed and signed-URL MP4 playback.
- Vitest unit tests.
- Playwright deferred unless time remains.
- Local-first; Vercel deployment if time permits.

These were proposed decisions, not verified implementation choices.

## 5. Credentials Kiro Crew initially listed

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `AI_BASE_URL`
- `AI_API_KEY`
- `AI_MODEL`

The user did not have these credentials ready and selected Demo Mode first.

Security correction from the user's approval:
- Do not use Supabase service-role key for ordinary student grading or data access.
- Use authenticated, user-scoped database operations and RLS.
- Reserve service-role access for necessary administrative operations.
- Keep service-role credentials server-only.

## 6. Kiro Crew's listed risks

| Risk | Proposed mitigation |
|---|---|
| No AI provider | Clearly labelled Demo Mode with seeded questions |
| Supabase RLS complexity | Write and test migrations before UI |
| `pdf-parse` Windows compatibility | Test early; paste text/TXT first |
| 24-hour time limit | M1–M5 minimum; M6 polish last |
| Agent memory/host limits | One agent; small steps; no parallel spawns |

## 7. First proposed task

**M1-1:** Scaffold Next.js 14 + TypeScript strict + Tailwind in `c:\Users\Goodm\Downloads\EDUCHIMERA`, then immediately run `npm run build` to confirm a clean baseline.

## 8. User's approval

The user selected: **Approve but build Demo Mode first (no credentials yet).**

Additional approved requirements:
1. Fully functional Demo Mode without external credentials.
2. Clearly labelled fictional teacher and student accounts.
3. Seeded sample lessons, questions, and results; distinguish sample from live AI content.
4. Clean service adapters for later Supabase and real AI integration.
5. AI integrations server-side; no exposed secrets.
6. Demo authentication restricted to development/demo mode; never an insecure production fallback.
7. No service-role key for normal student grading/data access; authenticated user-scoped operations and RLS.
8. Preserve the EduChimera scope and design direction.
9. Begin M1-1: scaffold, install dependencies, establish structure, run initial build.
10. Work in small steps and report files, commands, tests, and errors.
11. Do not proceed blindly after failures.

## 9. Latest status

At the end of the conversation available for this handover:
- Plan: approved.
- Initial mode: Demo Mode.
- Credentials: not ready / not supplied.
- M1-1: requested, but no completion report yet.
- Next action: obtain Kiro Crew's M1-1 result, inspect actual files, and review the build before authorizing M1-2.

Do not assume the application has been scaffolded merely because M1-1 was approved.
