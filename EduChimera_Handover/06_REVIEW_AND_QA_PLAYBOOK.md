# 06 — Independent Review & QA Playbook

## 1. Review role

ChatGPT is the independent technical reviewer, product architect, and QA partner. Kiro Crew is the coding agent. The human developer owns final decisions and approvals.

ChatGPT must not assume it can see the local Windows workspace. The user must provide files, screenshots, logs, repository access, or use a supported desktop/workspace workflow. If local files are unavailable, ask for the exact relevant artifact rather than guessing.

## 2. Review cadence

Review at the end of every milestone, not after every keystroke.

1. Kiro reports work and pauses.
2. User shares report, screenshots, relevant files, or a ZIP.
3. ChatGPT inspects actual evidence.
4. ChatGPT identifies blockers, bugs, scope drift, security problems, and product gaps.
5. ChatGPT gives one exact next prompt for Kiro.
6. Kiro implements only the approved next task.
7. Repeat.

## 3. Review dimensions

| Dimension | Questions |
|---|---|
| Functional correctness | Does the feature work end-to-end, not just render? |
| Product coherence | Does it support the Teach → Learn → Assess → Diagnose → Revise loop? |
| UX/design | Is the experience clear, polished, responsive, and accessible? |
| AI quality | Is output valid, useful, and grounded in supplied lesson text? |
| Evidence integrity | Does each question quote an exact source passage? |
| Data integrity | Are records persisted correctly and linked to the right user/class? |
| Security | Are roles enforced server-side? Are answer keys protected? |
| Reliability | Are errors, empty states, loading states, and invalid inputs handled? |
| Testing | Were tests actually run? Do they cover important logic? |
| Hackathon fit | Does it fit Frankenstein and demonstrate meaningful Kiro use? |
| Presentation | Can the core value be understood in a short live demo/video? |

## 4. Feature acceptance checklists

### Foundation
- [ ] App starts on Windows using documented commands.
- [ ] `npm run build` passes.
- [ ] TypeScript strict mode has no relevant errors.
- [ ] Demo access is clearly labelled.
- [ ] Demo mode cannot be used as a production authentication bypass.
- [ ] Service adapters separate demo data from future Supabase/AI providers.

### Teacher lesson flow
- [ ] Teacher can create/select class.
- [ ] Teacher can create lesson with required metadata.
- [ ] Teacher can paste lesson notes.
- [ ] TXT/PDF support works only if claimed.
- [ ] Video link plays or is clearly rejected with a helpful error.
- [ ] Lesson saves and can be reopened.
- [ ] Teacher can edit and publish.

### Evidence Engine
- [ ] Output is schema-validated.
- [ ] Question has a correct answer and explanation.
- [ ] Question has a concept tag.
- [ ] Question has an exact source quotation.
- [ ] Valid quotation passes.
- [ ] Invalid/unsupported quotation is rejected or flagged.
- [ ] Teacher can edit generated content.
- [ ] Student cannot access answer keys before grading.
- [ ] UI distinguishes live AI generation from seeded demo questions.

### Student and assessments
- [ ] Student sees only assigned/published lessons.
- [ ] Video and notes display correctly.
- [ ] Quiz/test can be completed and submitted.
- [ ] Server calculates score from protected answer keys.
- [ ] Duplicate or malformed submissions are handled.
- [ ] Result visibility follows teacher settings.
- [ ] Student sees only their own attempts/results.

### Learning Gap Radar
- [ ] Accuracy is calculated from saved responses.
- [ ] Concept mapping is correct.
- [ ] Sample size is visible or understandable.
- [ ] Weak concepts are identified consistently.
- [ ] Recommendations relate to the actual weak concepts.
- [ ] Seeded data is labelled demo data.

### Security
- [ ] No secrets in browser bundle or Git.
- [ ] `.env` ignored; `.env.example` safe.
- [ ] Server-side role checks exist.
- [ ] Supabase RLS is tested if Supabase is enabled.
- [ ] Service-role key is not used for normal student access/grading.
- [ ] Student payload does not contain answer keys.
- [ ] Upload MIME/type/size validation exists.
- [ ] Private file access uses scoped signed URLs.
- [ ] No arbitrary server-side URL fetching.

## 5. Evidence to request from Kiro

At each checkpoint ask for:
- `git status --short`
- `git diff --stat`
- Relevant `git diff` or file contents.
- `package.json` scripts.
- Exact build/test/lint/typecheck commands and outcomes.
- Screenshots or short screen recording of the real app.
- Relevant schema/migration files.
- `.kiro` files that show specs/steering/hooks.
- A list of known bugs and limitations.

Do not ask the user to paste secrets. Do not ask for `.env` contents.

## 6. How to review a weak-model coding agent

Because the user expects Kiro's free model may be weaker:
- Give one task at a time.
- Avoid vague tasks like “finish the whole app.”
- Require file paths and acceptance criteria before code.
- Require it to inspect existing files first.
- Tell it not to rewrite unrelated code.
- Run checks immediately after each task.
- If it fails, ask for diagnosis and a minimal fix, not a full rewrite.
- Avoid parallel agents and overlapping edits.
- Ask it to summarize what it changed and what remains.
- Keep the application runnable after each milestone.

## 7. Final judge-facing test

The reviewer should be able to follow this exact demo without narration gaps:

1. Teacher enters Demo Mode.
2. Teacher creates a class and a lesson with notes and video.
3. EduChimera produces a summary/concepts and questions (or clearly labelled sample generation in Demo Mode).
4. Teacher sees exact supporting evidence and reviews questions.
5. Teacher publishes.
6. Student enters Demo Mode.
7. Student opens the lesson and watches/reads it.
8. Student completes a quiz/test.
9. App grades the attempt.
10. Learning Gap Radar identifies a concept to revise from the attempt.

If any step is mocked, explain it honestly. Do not present sample data as real AI output or real student results.
