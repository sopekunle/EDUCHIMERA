# EduChimera MVP — Design

## Architecture decisions

| Decision | Choice | Reason |
|---|---|---|
| Framework | Next.js 14 App Router | SSR, server actions, single repo |
| Auth | Supabase Auth (email/password) | Built-in RLS integration |
| DB | Supabase Postgres | RLS, migrations, free tier |
| Storage | Supabase Storage (private buckets) | Signed URLs, ownership checks |
| AI adapter | Server-only route handler | Never exposes key; swappable provider |
| PDF extraction | pdf-parse (server-side) | No OCR, text PDFs only |
| Validation | Zod | Schema re-use across API + DB |
| Styling | Tailwind + custom CSS vars | Navy/indigo/teal brand |
| Charts | Recharts | Learning Gap bar chart |
| Tests | Vitest | Fast, TS-native |

## Database tables (simplified)

```
profiles          id, role(teacher|student), full_name
classes           id, teacher_id, name, level, subject
enrollments       class_id, student_id
lessons           id, class_id, title, subject, level, description, objectives, status(draft|published), video_url, video_type(youtube|mp4)
lesson_files      id, lesson_id, storage_path, file_type, extracted_text
source_chunks     id, lesson_id, content, chunk_index, char_start, char_end
assessments       id, lesson_id, settings(JSONB: duration_mins, pass_pct, release_policy)
questions         id, assessment_id, type(mcq|tf), question_text, options(JSONB), concept, difficulty, source_chunk_id, supporting_quote
answer_keys       id, question_id, correct_answer, explanation   -- teacher+system read only
attempts          id, assessment_id, student_id, started_at, submitted_at, score_pct, status
attempt_answers   id, attempt_id, question_id, selected_answer, is_correct
```

## RLS rules (summary)
- profiles: own row only
- classes/lessons/assessments/questions: teacher sees own; student sees published for enrolled class
- answer_keys: SELECT denied for student role entirely
- attempts/attempt_answers: student sees own; teacher sees for own lesson
- Storage: teacher uploads to lessons/{lesson_id}/; student gets signed read URL only

## AI adapter interface
```ts
interface AIAdapter {
  generate(prompt: string, schema: ZodSchema): Promise<unknown>
}
```
Server route `/api/ai/generate` calls adapter; never reached by client JS directly.

## Quote verification algorithm
1. Normalize source text: lowercase, collapse whitespace.
2. Normalize quote: same.
3. `includes()` check. Reject if not found.
4. Store original-case quote; mark `quote_verified: true`.

## Evidence Engine per question
```json
{
  "question_text": "...",
  "type": "mcq",
  "options": ["A","B","C","D"],
  "concept": "light-dependent reactions",
  "difficulty": "medium",
  "source_chunk_id": "uuid",
  "supporting_quote": "exact text from notes",
  "quote_verified": true
}
```
Answer key stored separately: `{ "correct_answer": "B", "explanation": "..." }`

## Learning Gap calculation
```
mastery(concept) = sum(is_correct) / count(answers) for questions with that concept tag
```
Only shown when >= 1 answered question per concept. Flagged "insufficient data" below 2 questions.

## File upload flow
1. Client requests signed upload URL from `/api/storage/upload-url` (server validates ownership + mime + size).
2. Client uploads direct to Supabase Storage (no serverless proxy for video).
3. Client calls `/api/lessons/process-file` with storage path; server extracts text, creates source_chunks.

## Video playback
- YouTube: embed `<iframe>` with `youtube-nocookie.com`.
- MP4 (uploaded): generate signed URL server-side; `<video>` tag. Never proxy.
- HTTPS link: `<video>` tag pointing to external URL (teacher's responsibility for CORS).
