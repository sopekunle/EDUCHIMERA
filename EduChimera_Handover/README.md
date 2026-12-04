# EduChimera — Project Handover & Knowledge Base

**Purpose:** This folder preserves the project decisions, product specification, Kiroween 2026 requirements, Kiro prompts, implementation plan, and review process discussed with ChatGPT.

**Project:** EduChimera  
**Tagline:** One lesson. Limitless learning.  
**Hackathon category:** Frankenstein  
**Developer:** Solo  
**Development OS:** Windows  
**Primary development environment:** Kiro Crew  
**Kiro IDE:** Optional; may be used later  
**Build target discussed:** 24-hour MVP  
**Knowledge-base status date:** 2 December 2026

## How to use this folder

1. Extract or copy `EduChimera_Handover` into the root of your local `EDUCHIMERA` repository.
2. Open the `EDUCHIMERA` project folder in ChatGPT Desktop / Work, if local project access is available.
3. Start with `08_CHATGPT_DESKTOP_HANDOFF.md` and use the included handoff prompt.
4. Ask ChatGPT to inspect the **actual current repository** before recommending code changes. The status in this folder is historical context from the conversation and must not be treated as proof of the current filesystem state.

Suggested layout:

```text
EDUCHIMERA/
├── .kiro/
├── app/
├── package.json
├── ...
└── EduChimera_Handover/
    ├── README.md
    ├── 00_PROJECT_CONTEXT_AND_DECISIONS.md
    ├── 01_PRODUCT_SPECIFICATION.md
    ├── 02_KIROWEen_HACKATHON_RULES_AND_JUDGING.md
    ├── 03_KIRO_CREDITS_APPLICATION.md
    ├── 04_KIRO_WORKFLOW_AND_PROMPTS.md
    ├── 05_24_HOUR_BUILD_ROADMAP.md
    ├── 06_REVIEW_AND_QA_PLAYBOOK.md
    ├── 07_CURRENT_KIRO_CREW_PLAN_AND_STATUS.md
    ├── 08_CHATGPT_DESKTOP_HANDOFF.md
    └── 09_SOURCE_LINKS_AND_EVIDENCE.md
```

## Read in this order

| File | What it contains |
|---|---|
| `00_PROJECT_CONTEXT_AND_DECISIONS.md` | Project history, decisions, current constraints |
| `01_PRODUCT_SPECIFICATION.md` | Product vision, workflows, requirements, data model, security |
| `02_KIROWEen_HACKATHON_RULES_AND_JUDGING.md` | Official categories, rules, submission checklist, judging criteria |
| `03_KIRO_CREDITS_APPLICATION.md` | Credit form requirements, rejection reason, corrected description |
| `04_KIRO_WORKFLOW_AND_PROMPTS.md` | Kiro prompts, Kiro Crew / external harness notes |
| `05_24_HOUR_BUILD_ROADMAP.md` | Milestones and time allocation |
| `06_REVIEW_AND_QA_PLAYBOOK.md` | How ChatGPT should review each milestone |
| `07_CURRENT_KIRO_CREW_PLAN_AND_STATUS.md` | Kiro Crew's reported plan and the user's approval |
| `08_CHATGPT_DESKTOP_HANDOFF.md` | Copy/paste prompt to continue in ChatGPT Desktop |
| `09_SOURCE_LINKS_AND_EVIDENCE.md` | Primary source links and what each supports |

## Important accuracy rules

- This is a **handover summary**, not a verbatim export of every message.
- User-provided screenshots and messages are the source for the credit-form rejection and form details.
- Official Devpost rules were checked against the official Kiroween rules and event pages on 2 December 2026. Re-check them before submission because event pages can change.
- The Kiro Crew implementation plan is reported from Kiro Crew's response. It has **not** been independently verified against the local code in this handover.
- Never invent completed features, test results, Kiro usage, API integrations, or deployment status.
- Never put real API keys, passwords, private IDs, identity documents, or personal account data in this folder or in prompts.
- Keep `.kiro/` in the Git repository. The hackathon rules explicitly require it at the repository root and warn against ignoring it.
- The user's current Kiro Crew decision is **Demo Mode first, no external credentials yet**. Real Supabase and runtime AI integration can follow through adapters.

## Current known status

At the last conversation checkpoint, Kiro Crew had presented an implementation plan and asked for approval. The user approved it with Demo Mode first and additional security/architecture constraints. The user then asked for this handover folder. No subsequent M1 implementation report has been provided in the conversation yet.
