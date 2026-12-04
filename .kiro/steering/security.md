# EduChimera — Security Steering

## Role enforcement
- Role stored in `profiles.role`; set server-side only at sign-up.
- Every server action and route handler checks `profiles.role` via service-role client.
- RLS enforces the same rules at the DB layer as a second barrier.

## Answer key protection
- `answer_keys` table: RLS policy `USING (false)` for student role.
- Server grading reads answer_keys with service-role client only.
- Quiz API responses never include correct_answer or explanation for active attempts.

## Storage
- All buckets: private (no public access).
- Upload URL issued only after ownership check (teacher owns the lesson).
- Signed read URLs: 1-hour expiry; generated per request server-side.
- Allowed upload MIME types enforced: `text/plain`, `application/pdf`, `video/mp4`.
- Size limits enforced server-side before issuing upload URL.

## AI safety
- Lesson text sent to AI contains no student PII.
- AI prompt includes instruction to treat document content as educational material only.
- AI output validated with Zod; malformed or unsupported responses rejected.
- Quote verification is mandatory; unverified questions are dropped, not stored.

## Secrets
- No API keys or service-role keys in source code or committed files.
- `.env.local` in `.gitignore`; `.env.example` has placeholder strings only.
- `SUPABASE_SERVICE_ROLE_KEY` used only in server-side code; never in client bundle.

## Input validation
- All API route inputs validated with Zod before processing.
- File type validated by MIME type (not extension alone) server-side.
- Uploaded documents treated as untrusted; text extracted server-side.
