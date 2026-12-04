# EduChimera — Kiro Development Log

## How Kiro was used

### Spec-driven workflow
- `.kiro/specs/educhimera-mvp/requirements.md` — user stories derived from the product brief, reduced to testable acceptance criteria
- `.kiro/specs/educhimera-mvp/design.md` — architecture decisions, DB schema, RLS rules, AI adapter interface, quote verification algorithm, learning gap calculation
- `.kiro/specs/educhimera-mvp/tasks.md` — milestones with gate conditions; optional features separated from mandatory MVP

### Steering documents
- `.kiro/steering/product.md` — product vision, non-goals, demo personas; injected as a workspace rule that governed every code decision
- `.kiro/steering/technical.md` — stack, key rules (AI adapter server-only, answer key access, upload flow), directory layout; injected as a workspace rule
- `.kiro/steering/security.md` — role enforcement, storage rules, AI safety, secrets policy; injected as a workspace rule

### Quality-check hook
- `.kiro/hooks/quality-check.json` — manual hook running `npm run typecheck` then `npm test`; designed to be triggered before publishing a lesson or committing

### Real specification decisions captured in design.md
1. **Quote verification algorithm** — defined before implementation: normalize both sides with lowercase + collapsed whitespace, then `includes()`. This was implemented exactly as specced in `src/lib/ai/verify-quote.ts`.
2. **Answer key separation** — decided in design.md to put correct answers in a separate `answer_keys` table with RLS `USING (false)` for the student role, rather than a column on `questions`. This prevented any accidental client-side exposure.
3. **No serverless video proxy** — explicit constraint in both design.md and the technical steering rule; enforced by issuing signed upload URLs from a lightweight route handler.
4. **Demo mode flag** — `NEXT_PUBLIC_DEMO_MODE` environment variable; landing page and lesson workspace show a clearly labelled amber banner on seeded content.

## Tests
16 unit tests (Vitest) written against the spec's acceptance criteria:
- `src/test/grading.test.ts` — score calculation at 0%, 60%, 100%; empty answers; concept mastery sorting
- `src/test/verify-quote.test.ts` — exact match, case-insensitive, not found, too short, whitespace normalization; chunk indexing

All 16 pass cleanly (`npm test`).
