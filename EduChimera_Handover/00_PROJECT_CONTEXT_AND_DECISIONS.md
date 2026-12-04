# 00 — Project Context, History & Decisions

## 1. Project identity

- **Name:** EduChimera
- **Tagline:** One lesson. Limitless learning.
- **Audience:** Nigerian secondary school students and teachers, JSS1–SS3.
- **Category selected:** Frankenstein.
- **Developer/team:** One solo developer.
- **Operating system:** Windows.
- **Primary coding environment:** Kiro Crew.
- **Kiro IDE:** Optional; the user may use it later or not at all.
- **Target sprint:** A focused 24-hour MVP build.
- **Kiro model constraint:** User intends to use Kiro's free model, which they expect may be weaker. Prompts and implementation tasks must therefore be small, explicit, sequential, and testable.

## 2. How the idea evolved

1. An earlier project idea called **RelayDesk** was explored, but it was superseded.
2. The user proposed an education platform where teachers upload lesson videos and accompanying text/materials, and students use those materials to learn and complete automatically generated tests/exams that are scored by the system.
3. The project was first called **LessonForge AI**, but the user said the name was already heavily used.
4. The user selected **EduChimera**.
5. The user confirmed:
   - Target audience: secondary school.
   - Video support: both YouTube/online video links and uploaded MP4.
   - Assessments: both learning quizzes and more formal tests/examinations.
   - Project name: EduChimera.
6. The hackathon category selected for the credit request and project framing is **Frankenstein**.

## 3. Product thesis

EduChimera combines teacher-provided lesson materials, video playback, AI-assisted content transformation, assessments, automatic grading, and concept-level learning analytics in one secondary-school learning workflow.

The central loop is:

**Teach → Learn → Assess → Diagnose → Revise**

The differentiating feature is the **Evidence Engine**: AI-generated questions should be traceable to exact passages in the teacher's uploaded lesson text. Teachers should be able to review the question, correct answer, explanation, concept tag, and supporting quotation before publishing.

The **Learning Gap Radar** then uses actual student responses to identify concepts that need revision.

## 4. Decisions already made

| Topic | Decision |
|---|---|
| Project name | EduChimera |
| Target | Nigerian secondary schools, JSS1–SS3 |
| Team | Solo |
| OS | Windows |
| Main development tool | Kiro Crew |
| Kiro IDE | Optional |
| Coding model | Start with Kiro's free model |
| Coding workflow | One agent, small sequential tasks |
| Sprint | 24-hour MVP |
| Hackathon category | Frankenstein |
| Video | YouTube/HTTPS link and uploaded MP4 |
| Assessments | Quizzes and tests/exams |
| Lesson source | Teacher-provided text / TXT / text-based PDF |
| AI evidence | Exact supporting quote must be found in source notes |
| Student grading | Server-side calculation |
| Learning analytics | Concept-level accuracy from real attempts |
| Initial integrations | No external credentials available at start |
| Initial operating mode | Demo Mode with clearly labelled fictional seed data |
| Future integrations | Supabase and a real AI provider through adapters |
| Deployment | Local-first; deploy if time allows |

## 5. Why Frankenstein fits

The project is intended to combine several capabilities into a single coherent educational product:

- Teacher-created lesson content and attached video.
- Text/document extraction.
- AI-assisted summarization and question generation.
- Source-grounded question evidence and teacher review.
- Student learning and assessment.
- Server-calculated scores.
- Concept-level learning analytics and revision recommendations.

The pitch must explain why this combination is useful, not merely list technologies. The category's official definition is to stitch together a chimera of technologies into one app and make something unexpectedly powerful.

## 6. What is not decided / must not be assumed

- The final visual design and exact screen layouts are not yet approved.
- No real Supabase project or credentials were available at the planning checkpoint.
- No runtime AI provider or model was selected.
- No production deployment has been confirmed.
- No actual Kiro usage beyond the described planning/specification workflow should be claimed until evidenced.
- No implementation milestone should be called complete without inspecting the code and running the relevant checks.

## 7. Important distinction: three different AI/model concepts

Do not confuse these:

1. **Kiro coding model:** The model used by Kiro/Kiro Crew to write and modify EduChimera's source code. The user plans to begin with Kiro's free model.
2. **EduChimera runtime AI provider:** A model called by the finished application to generate lesson summaries/questions. This needs its own server-side provider credentials or a clearly labelled demo fallback.
3. **Alternative ACP coding harness:** Kiro Crew can, in supported builds, drive alternative agent harnesses such as OpenCode, Pi, or goose. Those harnesses use their own model/provider configuration. This is optional, not required for the current plan.

Using the Kiro coding model does not automatically supply an AI API key for EduChimera's runtime features.

## 8. Current project status as of the last conversation checkpoint

Kiro Crew had returned a plan and asked whether to start with credentials or Demo Mode. The user approved:

**“Approve but build Demo Mode first (no credentials yet).”**

The user also required:
- Full workflow in Demo Mode using clearly labelled fictional seed data.
- Service adapters so real Supabase and AI can be added without rewriting the app.
- Server-side AI secrets only.
- Demo authentication restricted to development/demo mode and not used as an insecure production fallback.
- No service-role key for ordinary student grading or data access; use authenticated, user-scoped operations and RLS. Reserve service-role access for necessary administrative operations.
- One small task at a time with exact file/command/test reports.

The latest reported first task was M1-1: scaffold the Next.js application and run an initial build. Completion has not yet been confirmed in the conversation.
