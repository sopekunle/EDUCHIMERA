# 04 — Kiro Crew Workflow, External Harness Notes & Prompts

## 1. Chosen development approach

- Use **Kiro Crew first**.
- Kiro IDE is optional.
- User is a solo developer on Windows.
- User wants to start with Kiro's free model, expected to be weaker.
- Use one agent and sequential work, not parallel subagents, unless the user explicitly changes this.
- Keep tasks small and bounded.
- Have Kiro inspect the workspace before editing.
- Do not let Kiro claim tests/builds passed unless it actually ran them.

## 2. Kiro Crew and external models: important clarification

Kiro Crew can drive an agent harness over ACP. The Kiro Crew documentation surfaced during research lists selectable backends in supported builds such as Kiro/Kiro CLI, Claude Code, Codex, OpenCode, Pi, goose, and others. The default is Kiro/kiro-cli in the documented setup.

For OpenCode, Pi, or goose, the external harness owns its model/provider configuration. Kiro Crew orchestrates the harness; it does not itself become an OpenRouter/Ollama API client. Availability depends on the installed Kiro Crew build and configuration.

This is optional. The current user decision is to use the Kiro free model first. If an external coding model is later considered:
1. Check the installed Kiro Crew version and available ACP backends.
2. Configure the chosen harness using its official instructions.
3. Keep API keys in the harness's supported secret store/environment mechanism.
4. Do not put keys in source files, chat prompts, or Git.
5. Record which model/harness was actually used for the hackathon Kiro write-up.

## 3. Initial Kiro Crew master orchestration prompt

This was the original prompt prepared for Kiro Crew before the compact master prompt:

```text
# EDUCHIMERA — KIRO CREW MASTER ORCHESTRATION

You are the Lead Product Architect and Engineering Coordinator for EduChimera, a professional AI-powered secondary school education platform being developed for Kiroween 2026.

Development environment: Windows.
Primary development platform: Kiro Crew.
Human team size: One developer.
Development sprint: 24 hours.
Hackathon category: Frankenstein.

Kiro IDE is optional and must not be treated as a required development dependency.

We may initially use an external agent harness and third-party model provider while awaiting our Kiro hackathon credits. The project must remain compatible with native Kiro Agent sessions when credits become available.

Use the provided EduChimera product specification as the authoritative product requirements.

## Your responsibilities

Act as the engineering team lead responsible for coordinating the complete development process.

Where supported by the active harness, organize specialized agents for:
1. Product architecture and specification.
2. Frontend engineering and premium UI/UX.
3. Backend engineering, database and authentication.
4. AI integration and source-grounded assessment generation.
5. Quality assurance, testing and security.

Use isolated Git worktrees or clearly separated file ownership to prevent conflicting agent changes.

If the active harness does not support subagent delegation, execute these responsibilities sequentially.

Do not create unnecessary agents or duplicate work.

## Initial task

Inspect the current workspace, operating system, available development tools, active agent harness and repository state.

Create a prioritized 24-hour implementation plan.

Generate:
- .kiro/specs/educhimera-mvp/requirements.md
- .kiro/specs/educhimera-mvp/design.md
- .kiro/specs/educhimera-mvp/tasks.md
- .kiro/steering/product.md
- .kiro/steering/tech.md
- .kiro/steering/structure.md
- .kiro/steering/design-system.md
- .kiro/steering/security.md
- docs/architecture.md
- docs/development-plan.md
- docs/kiro-development.md

Maintain a clear task ledger with dependencies, acceptance criteria, agent ownership and verified completion status.

Identify required external services and credentials without asking me to expose API keys in chat.

Do not implement the entire application yet.

Complete the architecture, specifications, scope assessment and task allocation first. Present the plan for my approval before beginning implementation.
```

## 4. Compact 24-hour Kiro master prompt

This is the prompt the user pasted into Kiro. Keep it as the authoritative original brief:

```text
# EduChimera — 24-hour MVP

Act as my senior engineer. I am a solo developer on Windows using Kiro's free model, which may be weak. Use one agent; avoid parallel subagents. Work in small steps. Avoid over-engineering; never generate the whole app at once.

## Product
EduChimera ("One lesson. Limitless learning.") is an AI-assisted platform for Nigerian secondary schools (JSS1–SS3). Teachers publish video lessons and notes. AI creates source-grounded summaries and quizzes. Students study, take assessments, get grades/explanations, and see what to revise. Core loop: Teach → Learn → Assess → Diagnose → Revise.

## Required demo
1. Teacher signs in, creates a class and lesson (title, subject, level, description).
2. Teacher adds notes by pasting text or uploading TXT/PDF, plus a YouTube/HTTPS link or small MP4. Play video only; do not claim to analyse/transcribe it.
3. AI generates a summary, key concepts and 5–10 multiple-choice/true-false questions from lesson text only.
4. Each question includes answer, explanation, concept and an exact supporting quote. Verify the quote exists in the notes; reject unsupported questions. Teacher reviews/edits before publishing.
5. Student signs in, views published lessons, watches video, reads notes and takes a quiz.
6. Server grades and saves attempts; show results/explanations according to teacher settings.
7. Learning Gap view calculates accuracy per concept from real answers and recommends weak concepts.

Seed a clearly labelled fictional SS1 Biology lesson on Photosynthesis for judges. Never fake results.

## Stack and security
Use Next.js App Router, TypeScript, Tailwind, Lucide, Supabase (Postgres, Auth, private Storage), Zod and Vitest. Keep one app, one database and server-side AI adapter. Support one OpenAI-compatible or Cloudflare AI endpoint via server-only environment variables. Never expose or commit secrets; provide `.env.example`. Deploy only if time permits.

If credentials/services are missing, explain blockers; label demo mode clearly. Enforce roles server-side and with RLS: teachers access only their classes; students only enrolled published lessons and their own results; answer keys never reach student clients.

Prioritize pasted text/TXT; add PDF only after core flow works. No OCR. Validate upload types/sizes (suggested: 50 MB video, 10 MB document), use private storage and signed URLs. Do not proxy large videos through serverless functions or fetch arbitrary URLs.

## UI
Create a polished responsive EdTech SaaS: midnight navy, indigo/violet and teal accents, clean typography, consistent spacing, teacher/student dashboards, lesson workspace, focused quiz screen, and loading/empty/error/success states. All visible buttons must work; prioritize clarity.

## Exclude
No video transcription/analysis, OCR, DOCX, essay grading, proctoring, payments, chat, live classes, parent portal, mobile app or enterprise features.

## Kiro workflow
Use Kiro meaningfully. Create `.kiro/specs/educhimera-mvp/requirements.md`, `design.md`, `tasks.md`, and product/tech/security steering files. Keep `.kiro` in Git. Add one useful quality-check hook if practical. Document actual Kiro work honestly.

## Start rules
FIRST inspect the workspace, tools and repository. Create a concise plan covering architecture, milestones, risks and missing credentials. Do not code until I approve. Then implement one small task at a time. Before each task state files and acceptance criteria; after it run checks and report exact results. Keep the app working at each milestone. If time is short, cut optional features, not the core flow.

Done: a judge can sign in as teacher, create/publish a lesson, generate/review questions, sign in as student, study, submit a quiz, receive a server-calculated score and see concept-level gaps. Provide README, setup, migrations/seed data, fictional demo accounts and limitations.
```

## 5. Checkpoint prompt given to Kiro Crew

Use this after a meaningful block of work. It was first intended before implementation; it can be adapted for later milestones.

```text
# EDUCHIMERA — ENGINEERING CHECKPOINT

Pause further implementation. Act as a technical lead reporting to the project owner.

Do not create, modify or delete any files during this checkpoint.

Inspect the actual workspace and report:

1. Current status:
- What stage are you at?
- What tasks are complete?
- Are you still following the approved 24-hour MVP scope?

2. Files created:
- List every file created or modified, with path and purpose.
- Read the actual requirements.md, design.md, tasks.md and steering files.
- Do not claim files exist without verifying them.

3. Architecture:
- Frontend.
- Backend.
- Database.
- Authentication and roles.
- AI provider integration.
- Document processing and source evidence validation.
- Assessment and grading.

4. Environment:
- List required service/environment variable NAMES only.
- Never reveal keys or secrets.
- Identify missing credentials/configuration.

5. Quality:
- Commands actually executed.
- Installation status.
- TypeScript status.
- Lint status.
- Test status.
- Build status.
- Never claim checks passed if they were not run.

6. Risks:
- Technical risks.
- Incomplete requirements.
- Unnecessary complexity.
- Anything threatening the 24-hour deadline.

7. Recommend ONE smallest, highest-priority next task:
- Files to change.
- Expected functionality.
- Acceptance criteria.
- Test method.

If implementation has not started, present architecture and plan and wait for approval.
If implementation has started, preserve existing work and report actual state.
Do not begin another task until the project owner approves this checkpoint.
```

## 6. User's actual approval: Demo Mode first

The user approved Kiro Crew's plan with this instruction. This is the latest approved implementation direction:

```text
I approve the implementation plan. Choose Demo Mode first because I don't have Supabase or external AI API credentials ready yet.

Start M1 immediately, with these additional requirements:

1. Build a fully functional Demo Mode that works without external credentials.
2. Provide clearly labelled fictional teacher and student demo accounts.
3. Use seeded sample lessons, questions and assessment results. Clearly distinguish sample data from real AI-generated content.
4. Implement the application using clean service adapters so we can connect Supabase and a real AI provider later without rewriting the application.
5. Keep all AI integrations server-side. Never expose API keys or secrets.
6. Demo authentication must be restricted to development/demo mode and must not become an insecure production authentication fallback.
7. Do not use the Supabase service-role key for ordinary student grading or data access. Use authenticated, user-scoped database operations and RLS. Reserve service-role access for necessary administrative operations.
8. Keep the original EduChimera product scope and design direction.

Begin with M1-1: scaffold the application, install dependencies, establish the folder structure and run the initial build.

Work in small steps. Report the files changed, commands executed, test results and any errors after each task. Do not proceed blindly when something fails.

Our priority is a working, professional demonstration of EduChimera within 24 hours.
```

## 7. How to ask Kiro for the next task

Use this pattern for every milestone:

```text
Implement only [TASK ID / TASK NAME].

Before coding:
1. Inspect the relevant files and current repository state.
2. State the exact files you plan to create/modify.
3. State acceptance criteria and test commands.
4. Identify dependencies or blockers.

Then implement only this task.

After coding:
1. List changed files.
2. Explain behavior implemented.
3. Run the stated checks.
4. Report exact command output/status.
5. List remaining issues.
6. Do not start the next task without approval.

Preserve working functionality. Do not rewrite unrelated files. Do not invent test results.
```

## 8. Kiro implementation principles

- Use the `.kiro/specs/` requirements, design, and tasks as the implementation contract.
- Use steering files to keep product, technical, structural, design, and security decisions consistent.
- Keep the task list updated with honest status.
- Add a useful quality hook only if it can be configured and tested without derailing the MVP.
- Keep all `.kiro` artifacts in Git for the hackathon.
- Use one agent and avoid parallel work to reduce merge conflicts and model confusion.
- Keep Kiro's work auditable: record prompts, decisions, generated specs, hooks, and test evidence.
