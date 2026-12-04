# EduChimera — Technical Steering

## Stack
- Next.js 14 App Router, TypeScript strict
- Tailwind CSS (custom design tokens)
- Lucide React (icons only, no emoji icons)
- Recharts (learning gap chart)
- Supabase (Postgres + Auth + Storage)
- pdf-parse (server-side PDF text extraction, no OCR)
- Zod (all API inputs + AI outputs)
- Vitest (unit tests)

## Key rules
1. AI adapter lives in `src/lib/ai/` — server-only, never imported from client components.
2. Answer keys: queried only by server actions/routes; RLS denies student role.
3. File uploads: signed URL from server → browser uploads direct to Storage (no proxy for video).
4. All role checks: server-side first, then RLS as second layer.
5. No secrets in source; .env.example has placeholder values only.
6. `npm run build` must pass clean before each milestone gate.

## Directory layout
```
src/
  app/           # Next.js App Router pages
    (auth)/      # sign-in, sign-up
    (teacher)/   # teacher dashboard routes
    (student)/   # student portal routes
    api/         # route handlers (AI, storage, grading)
  components/    # shared UI components
  lib/
    supabase/    # browser + server helpers
    ai/          # AI adapter (server-only)
    validation/  # Zod schemas
    quiz/        # grading, mastery calc
  types/         # shared TypeScript types
supabase/
  migrations/    # SQL migration files
  seed.sql       # demo data seed
```

## Environment variables (required)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
AI_PROVIDER=openai          # or cloudflare
AI_BASE_URL=                # OpenAI-compatible base URL
AI_API_KEY=
AI_MODEL=
```
