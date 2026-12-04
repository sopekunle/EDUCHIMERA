# 01 — EduChimera Product Specification

## 1. Product overview

**EduChimera** is an AI-assisted learning platform for Nigerian secondary schools (JSS1–SS3). Teachers create classes and publish lessons containing text notes and video. The platform can transform lesson text into source-grounded summaries, key concepts, quizzes, and tests. Students study published lessons, complete assessments, receive grades and explanations, and see which concepts need more revision.

**Tagline:** One lesson. Limitless learning.

**Core loop:** Teach → Learn → Assess → Diagnose → Revise.

## 2. Users and roles

### Teacher
- Creates and manages classes.
- Creates lessons with subject, class level, title, description, text notes, and video.
- Generates and reviews AI-assisted lesson material and assessment questions.
- Edits, approves, and publishes lessons and assessments.
- Reviews student attempts and concept-level performance.

### Student
- Views classes/lessons they are enrolled in or assigned to.
- Reads lesson notes and watches the attached video.
- Completes quizzes and tests/examinations.
- Sees permitted scores, explanations, and revision recommendations.
- Views their own progress and learning gaps.

### Admin
Not required for the 24-hour MVP. Do not build an admin portal unless later requested.

## 3. Main user journeys

### A. Teacher creates and publishes a lesson

1. Teacher signs in.
2. Teacher creates a class or selects an existing class.
3. Teacher creates a lesson with:
   - Title
   - Subject
   - Class level (JSS1–SS3)
   - Description
   - Lesson notes (paste text first; TXT and text-based PDF later)
   - Video source: YouTube/HTTPS URL or uploaded MP4
4. System stores the lesson and source text.
5. Teacher can request AI processing.
6. System produces:
   - Short lesson summary
   - Key concepts
   - 5–10 assessment questions
   - Correct answers
   - Explanations
   - Concept tags
   - Exact source quotations supporting each question
7. Evidence validator checks that every quotation occurs in the source notes. Unsupported questions are rejected or flagged, not silently accepted.
8. Teacher reviews and edits generated content.
9. Teacher publishes the lesson and selected assessment.

### B. Student studies a lesson

1. Student signs in.
2. Student sees their available classes and published lessons.
3. Student opens a lesson.
4. Student watches the attached video (YouTube embed or private MP4 via signed URL).
5. Student reads lesson notes and summary.
6. Student starts the published quiz/test.

### C. Student completes an assessment

1. Student receives questions without answer keys.
2. Student submits answers.
3. Server validates the attempt and calculates the score.
4. Attempt and answer records are persisted.
5. Results and explanations are shown according to teacher settings.
6. The student's concept-level performance is updated.

### D. Teacher and student use Learning Gap Radar

- Aggregate actual submitted answers by concept.
- Calculate accuracy for each concept.
- Identify weak concepts using a clear threshold or ranking.
- Recommend revision based on concepts with low accuracy.
- Teacher view: class-level concept gaps and student progress.
- Student view: personal concepts to revisit.
- Never display invented analytics as real. Demo data must be explicitly labelled.

## 4. Flagship feature: Evidence Engine

The Evidence Engine should make EduChimera more trustworthy than a generic quiz generator.

Each generated question should contain:
- Question text.
- Question type (multiple choice or true/false for MVP).
- Answer options, if applicable.
- Correct answer (stored server-side and not sent to student clients before grading).
- Explanation.
- Concept tag.
- Exact supporting quotation from teacher-provided lesson text.
- Optional source location/page if extraction provides it.

Validation rules:
1. The AI must use the lesson's text as the source of truth.
2. Every generated question must include a supporting quotation.
3. The application checks whether the quotation is present in the original extracted text (normalize whitespace conservatively; do not accept a merely similar unsupported quote).
4. If the quote is absent, flag or reject the question.
5. Teacher review is required before publication.
6. Do not claim the system analyses/transcribes a video. In the MVP, video is for playback only.

## 5. Assessments

MVP supports:
- Short quizzes.
- More formal tests/examinations using the same question engine.

Question types:
- Multiple choice.
- True/false.

Question count:
- AI generation target: 5–10 questions per lesson.

Grading:
- Server-side only.
- Score derived from saved question keys and submitted answers.
- Never trust a score calculated by the browser.
- Store attempts and individual responses.
- Student clients must not receive answer keys before submission/grading.

Teacher settings can determine when scores and explanations become visible.

## 6. Video and document support

### Video
- YouTube/HTTPS link: embed/playback only.
- Uploaded MP4: store privately and deliver using signed URLs.
- No video transcription, summarization, or analysis in the MVP.
- Do not proxy large videos through serverless functions.
- Validate file type and size.
- Proposed planning limits: video up to 50 MB; document up to 10 MB. Adjust if the chosen storage provider imposes lower limits.

### Lesson notes
Priority order:
1. Paste text into the lesson editor.
2. TXT upload.
3. Text-based PDF extraction.
4. No OCR in the MVP.
5. DOCX deferred.

If PDF extraction is unreliable or consumes too much time, ship paste-text/TXT first and clearly communicate the limitation.

## 7. Demo Mode

Demo Mode is the first implementation target because the developer has no Supabase or runtime AI credentials ready.

Demo Mode must:
- Work without external credentials.
- Provide clearly labelled fictional teacher and student demo accounts.
- Include fictional sample class, lesson, questions, and assessment attempts.
- Clearly label seeded sample content and sample results as demo data.
- Support the complete demonstration flow as far as practical: teacher creates/edits a lesson, publishes it, student opens it, student submits an assessment, score is calculated, concept gaps are shown.
- Never pretend seeded questions were generated by a live model.
- Never pretend sample results are real students' results.
- Be disabled or safely restricted in production. It must not become an insecure production authentication fallback.

Use clean service interfaces/adapters so Supabase and a real AI provider can be connected later without rewriting business logic.

## 8. Proposed technical architecture

This was Kiro Crew's proposed architecture, not yet verified against the actual repository:

```text
Next.js App Router
  ├── Server Actions / Route Handlers
  │     ├── Authentication / role checks
  │     ├── Lesson and assessment services
  │     ├── Server-side AI adapter
  │     └── Data-access adapters
  │
  ├── Demo adapters (initial mode)
  │
  └── Supabase adapters (later)
        ├── Postgres with RLS
        ├── Auth
        └── Private Storage
```

Proposed stack:
- Next.js App Router (Kiro Crew proposed Next.js 14; verify supported/current dependencies before scaffolding).
- TypeScript strict mode.
- Tailwind CSS.
- Lucide icons.
- Supabase Postgres, Auth, and private Storage for real integration.
- Zod for input/output validation.
- Vitest for unit tests.
- Server-side AI adapter supporting one OpenAI-compatible or Cloudflare AI endpoint.

Do not over-engineer. One app, one database, one storage project, no microservices or external queue for this MVP.

## 9. Data model (conceptual)

The exact schema can be adjusted during design, but the core entities are:

- `profiles`: user identity and role (`teacher` or `student`).
- `classes`: teacher-owned class, name, subject/level metadata.
- `enrollments`: student-to-class relationship.
- `lessons`: class, teacher, title, subject, level, description, notes, video metadata, publication status.
- `lesson_concepts`: concepts extracted/curated for a lesson.
- `assessments`: lesson, type (quiz/test), publication/settings.
- `questions`: question content, options, concept, explanation, evidence quote, publication state.
- `question_keys`: protected correct answers; never exposed to student clients before grading.
- `attempts`: student, assessment, timestamps, score/status.
- `responses`: attempt, question, submitted answer, correctness.
- `revision_recommendations`: student, concept, evidence/accuracy basis, recommendation.

For Demo Mode, use a mock/in-memory or local persistence adapter appropriate to the app. Clearly document whether demo changes survive a restart. Do not claim persistence if it is not implemented.

## 10. Security and privacy requirements

- Enforce roles server-side.
- For Supabase, use RLS policies for teacher-owned classes and student enrollments.
- Students can access only enrolled/published lessons and their own results.
- Teachers can access only their own classes and relevant student performance.
- Never send answer keys to student browser code before grading.
- Keep AI API keys and Supabase service-role key server-only.
- Do not use the service-role key for ordinary student grading/data access. Use authenticated, user-scoped database operations and RLS; reserve service-role access for necessary administrative tasks.
- Never commit `.env` or credentials.
- Provide `.env.example` with variable names and safe placeholders only.
- Use private storage and signed URLs for uploaded videos/documents.
- Validate uploads by type and size.
- Do not fetch arbitrary user-provided URLs server-side (avoid SSRF). For YouTube/HTTPS video, validate allowed hosts or treat as client-side embed/link only.
- Do not log secrets or sensitive student data.
- Demo authentication must be clearly separated from production authentication and must not be enabled as a production bypass.

## 11. User interface direction

Professional, modern EdTech SaaS:
- Midnight navy foundation.
- Indigo/violet and teal accents.
- Clean, readable typography.
- Consistent spacing and restrained use of cards.
- Responsive desktop/mobile layouts.
- Teacher dashboard.
- Student dashboard.
- Lesson workspace.
- AI review / Evidence Engine panel.
- Focused assessment screen.
- Results and Learning Gap Radar.
- Loading, empty, error, success, and disabled states.
- Every visible button must work; remove or clearly disable placeholder controls.

Do not spend the whole sprint on animation or decorative UI. A polished, complete end-to-end flow is more important.

## 12. Explicitly out of scope for the 24-hour MVP

- Video transcription or video understanding.
- OCR.
- DOCX processing.
- Essay grading.
- Proctoring.
- Payments.
- Chat/messaging.
- Live classes.
- Parent portal.
- Native mobile app.
- Enterprise administration.
- Microservices, queues, complex analytics infrastructure.
- Unnecessary social features.

## 13. Definition of done

A judge can:
1. Sign in as a clearly labelled demo teacher.
2. Create/select a class.
3. Create a lesson with notes and a video link or supported video file.
4. Generate or load clearly labelled AI/demo assessment material.
5. Review evidence-backed questions and publish.
6. Sign in as a demo student.
7. Open and study the published lesson.
8. Complete an assessment.
9. Receive a server-calculated score.
10. See explanations according to settings.
11. See concept-level learning gaps based on the actual demo attempt or explicitly labelled seeded attempt.

The repo must include setup instructions, seed/demo accounts, migrations if applicable, tests, limitations, and the `.kiro` project configuration directory.
