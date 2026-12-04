# EduChimera MVP — Requirements

## Mandatory user stories

### Teacher
- T1  Sign in and see a dashboard with class + lesson counts.
- T2  Create a class (name, level JSS1–SS3, subject).
- T3  Create a lesson (title, subject, level, description, learning objectives, draft state).
- T4  Paste plain text, upload TXT or PDF (<= 10 MB) as lesson notes.
- T5  Add a YouTube URL or HTTPS MP4 link, or upload an MP4 (<= 50 MB) for playback only.
- T6  Trigger AI generation: summary, key concepts, 5–10 MCQ/T-F questions from lesson text.
- T7  Every generated question carries: answer, explanation, concept tag, supporting quote.
- T8  Quotes are verified against stored source text; unsupported questions are rejected.
- T9  Review, edit and delete generated questions before publishing.
- T10 Publish a lesson (makes it visible to enrolled students).
- T11 View student attempt results and class-level concept accuracy.

### Student
- S1  Sign in and see enrolled published lessons.
- S2  Open a lesson: watch video, read notes, read AI summary and key concepts.
- S3  Start and submit a quiz for a published lesson.
- S4  Receive a server-calculated score and per-question feedback (if teacher allows).
- S5  See a Learning Gap view: accuracy per concept from their own submitted answers.

### Demo
- D1  Seed: fictional teacher account, student account, SS1 Biology "Photosynthesis in Plants" lesson with notes, questions and seeded attempt.
- D2  Labels clearly distinguish seeded demo content from live AI-generated content.

## Constraints
- AI analyzes text only; never claims to transcribe or analyze video.
- Answer keys never reach student clients; enforced server-side + RLS.
- Role assignment is server-only; never trusted from client.
- No real student PII sent to AI.
- No secrets in repository; .env.example has placeholders only.
- Production build must succeed; tests must run and not be fabricated.
