# 05 — 24-Hour Build Roadmap

This is a time-boxed plan, not a claim that the work has already been completed. Adjust based on the actual repository state and remaining time.

## Guiding principle

Build a complete, believable teacher-to-student learning loop. Do not spend hours on decorative dashboards before the core flow works. Keep the Evidence Engine and Learning Gap Radar as the distinctive features.

## Milestones

| Milestone | Target time | Scope | Acceptance |
|---|---:|---|---|
| M1 Foundation | Hours 1–3 | Scaffold, app shell, styling, demo auth/service layer | App starts and builds; demo teacher/student entry works safely in demo mode |
| M2 Lesson Studio | Hours 4–7 | Class/lesson creation, notes input, video link/MP4 handling | Teacher creates and saves a lesson with notes and video source |
| M3 AI + Evidence | Hours 8–11 | Summary, concepts, 5–10 questions, quote validation, teacher review | Questions are source-grounded, validated, editable, and publishable; demo generation is labelled if no live model |
| M4 Student + Assessment | Hours 12–18 | Student dashboard, lesson view, video playback, quiz/test, server grading | Student completes an assessment and receives a server-calculated result |
| M5 Learning Gap Radar | Hours 19–21 | Concept accuracy, weak-concept identification, revision guidance | Analytics derive from actual or clearly labelled demo attempts |
| M6 Polish + Submission | Hours 22–24 | QA, responsive polish, README, seed/demo data, deployment/video preparation | Build/tests pass, demo path is reliable, limitations are documented |

## Recommended task order

### M1 — Foundation
1. Inspect repo and available tools.
2. Scaffold Next.js App Router + TypeScript strict + Tailwind.
3. Establish folder structure and shared UI shell.
4. Create service interfaces for demo data and later integrations.
5. Add demo sign-in that is restricted to development/demo mode.
6. Run initial build and report.

### M2 — Lesson Studio
1. Teacher dashboard.
2. Class creation/selection.
3. Lesson creation form.
4. Paste notes first.
5. TXT upload.
6. Add YouTube/HTTPS video source.
7. Add MP4 upload only if private storage/local demo handling can be implemented safely.
8. Text-based PDF extraction only after core flow works.

### M3 — AI + Evidence
1. Define strict Zod schemas for AI output.
2. Create server-side AI adapter interface.
3. Add deterministic Demo Mode generator or clearly labelled sample content if no runtime API exists.
4. Generate summary and concept list.
5. Generate 5–10 MCQ/true-false questions.
6. Require exact supporting quote per question.
7. Validate each quote against original notes.
8. Flag/reject unsupported questions.
9. Teacher can edit/review before publishing.
10. Ensure answer keys are not exposed to student clients.

### M4 — Student + Assessment
1. Student dashboard.
2. List published lessons for enrolled students.
3. Lesson study page with notes and video.
4. Quiz/test interface.
5. Submit answers to server-side handler.
6. Grade from protected answer keys on server.
7. Persist attempts/responses through the current adapter.
8. Display results/explanations according to teacher settings.

### M5 — Learning Gap Radar
1. Aggregate response accuracy by concept.
2. Show clear accuracy values and sample size.
3. Identify low-performing concepts.
4. Recommend which lesson sections/concepts to revisit.
5. Separate teacher class view from student personal view.
6. Clearly label seeded/demo results.

### M6 — Final QA and submission prep
1. Test teacher workflow from login through publish.
2. Test student workflow from login through quiz and result.
3. Test evidence quote validation with valid and invalid quotes.
4. Test student cannot retrieve answer keys before grading.
5. Test teacher/student access boundaries.
6. Test upload validation.
7. Run lint, typecheck, unit tests, and production build.
8. Fix critical errors.
9. Update README with setup, demo accounts, environment variables, limitations.
10. Ensure `.kiro/` is committed and not gitignored.
11. Prepare public GitHub repo and license.
12. Deploy if time permits.
13. Record a concise end-to-end demo video under 3 minutes if submitting to Kiroween.

## If time runs short

Cut in this order:
1. DOCX, OCR, video transcription.
2. Advanced analytics and charts.
3. MP4 upload if it blocks reliable YouTube playback and notes workflow.
4. Complex PDF handling.
5. Deployment polish if local demo is reliable and submission requirements permit.

Do **not** cut:
- Working teacher/student workflow.
- Source-grounded question evidence.
- Server-side grading.
- Protection of answer keys.
- Clear distinction between demo/seed data and live AI/real student data.
- Basic responsive, polished design.
- Kiro usage evidence and `.kiro` artifacts.

## Critical path

```text
Scaffold
  → Demo access
  → Teacher class/lesson
  → Notes + video
  → AI/demo question generation
  → Evidence validation + teacher publish
  → Student study
  → Assessment submission
  → Server grading
  → Concept-level learning gaps
  → QA + demo
```

## Daily status format

At each checkpoint, ask Kiro to report:

- Current milestone and task ID.
- Completed items (with evidence).
- In-progress item.
- Files changed.
- Commands run and exact outcomes.
- Bugs/blockers.
- Remaining time estimate.
- One recommended next task.

Never mark a milestone complete based only on generated code or a claim that it should work.
