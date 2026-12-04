# 02 — Kiroween 2026: Categories, Rules, Judging & Submission

**Checked against official Devpost pages on 2 December 2026.** Always re-open the official rules before final submission because organizers may update details.

Official links:
- Event: https://kiroween.devpost.com/
- Official rules: https://kiroween.devpost.com/rules
- Resources: https://kiroween.devpost.com/resources
- Kiro documentation: https://kiro.dev/docs/

## 1. Project requirement

The official rules require a **working software application built using Kiro** (IDE, CLI, Web, and/or Kiro Crew). The rules warn that insufficient use of Kiro can result in disqualification at the judges' discretion.

The project must:
- Be a working application.
- Run consistently on its intended platform.
- Function as depicted in the demo video and described in the submission.
- Be a new project built during the hackathon Submission Period (October 30–December 4, 2026). Pre-existing code/work incorporated must be disclosed; standard frameworks, libraries, and starter templates are permitted.
- Use third-party SDKs/APIs/data only with appropriate authorization and compliance with their terms.

## 2. Official categories

| Category | Official idea | EduChimera fit |
|---|---|---|
| Resurrection | Bring a dead technology back to life / reimagine obsolete tech | Not selected |
| **Frankenstein** | Stitch together a chimera of technologies into one app | **Selected** |
| Skeleton Crew | A lean reusable template demonstrated through two distinct applications | Not selected |
| Costume Contest | Any app with a polished, unforgettable haunting UI | Not selected |

EduChimera is entered/planned as **Frankenstein** because it combines teacher lesson materials, video playback, AI-assisted source-grounded content generation, assessments, grading, and learning analytics into one learning workflow.

## 3. Dates

Official Devpost rules currently show:
- Registration period: October 13, 2026, 8:30 AM Pacific Time through December 4, 2026, 2:00 PM Pacific Time.
- Submission period: October 30, 2026, 9:00 AM Pacific Time through December 4, 2026, 2:00 PM Pacific Time.
- Judging period: December 16, 2026 through January 29, 2027.

The event page gives the submission deadline as **Friday, December 4, 2026 at 2:00 PM Pacific Time** (10:00 PM UTC; 11:00 PM Nigeria time in December, subject to local time rules).

As of the handover date, 2 December 2026, the submission deadline had not yet passed, but the credit-request deadline shown on the Resources page had passed.

## 4. Judging process

### Stage One — baseline pass/fail
Judges assess whether the idea meets baseline viability:
- Does it reasonably fit the chosen theme/category?
- Does it reasonably apply the required Kiro tools?

### Stage Two — five equally weighted criteria

Each criterion is worth 20% (10 points in the published rules):

1. **Potential Impact (20%)**
   - Real problem and real audience.
   - Evidence the demonstrated solution addresses the problem.
   - Usefulness, intuitiveness, accessibility.
   - Would someone actually use it?

2. **Technological Implementation (20%)**
   - How thoroughly and skillfully Kiro is used.
   - Thoughtful AI development strategy.
   - Impactful use of Kiro tools and features.
   - Experimentation and understanding of Kiro capabilities.

3. **Design (20%)**
   - Complete, coherent product experience, not merely a technical proof of concept.
   - Intuitive, polished, intentional design.

4. **Innovation / Idea (20%)**
   - Creativity and novelty.
   - Differentiation from existing concepts.
   - Unusual technologies or public resources combined in a distinctive way.

5. **Presentation (20%)**
   - Video clearly demonstrates the app working end-to-end.
   - Pitch explains problem, audience, and value.
   - Presentation is clear, memorable, and easy to follow.

**Strategy for EduChimera:** Build a genuinely working teacher-to-student loop; make the Evidence Engine and Learning Gap Radar visible in the demo; show actual Kiro specs/steering/hooks or other features that were genuinely used; and make the demo video tell a clear story.

## 5. Submission checklist

The official rules require / describe the following:

- [ ] Project built using Kiro.
- [ ] Correct category selected (Frankenstein).
- [ ] Working application URL.
- [ ] If login is required, provide judge credentials and testing instructions in the Devpost form.
- [ ] Text description explaining features and functionality.
- [ ] Demo video under 3 minutes.
- [ ] Video uploaded to YouTube and publicly visible.
- [ ] Video shows the project functioning on the device/platform for which it was built.
- [ ] Avoid third-party trademarks and copyrighted music/material unless permission exists.
- [ ] Public GitHub repository (not GitLab or Bitbucket).
- [ ] Repository includes source code, assets, and setup instructions.
- [ ] Repository has an open-source license visible at the top/About area.
- [ ] `.kiro/` directory exists at the root and is not in `.gitignore`.
- [ ] Kiro usage write-up explains how Kiro was used.
- [ ] Project is available free of charge for judging/testing through the judging period.
- [ ] All submission materials are in English or include the required English translation.

The rules specifically say the `.kiro` directory should demonstrate Kiro use through artifacts such as specs, hooks, and steering. Do not delete it or ignore it.

## 6. Kiro usage write-up: what judges want to understand

The rules explicitly invite entrants to explain:
- Which Kiro surface was used: IDE, CLI, Web, Crew; and differences if multiple were used.
- Custom agents: which ones were created/used and their impact.
- Agent hooks: what workflows were automated and how they helped.
- Spec-driven development: how specs were structured and how this compared with vibe coding.
- Steering docs: how they guided Kiro's responses.
- MCP: what capabilities or workflows MCP enabled.
- Property-based testing: whether it found issues beyond unit tests.
- Kiro powers: which bundled expertise/workflows were used.
- Third-party tooling/integrations used.

**Important:** Do not claim a Kiro feature was used unless it was actually used and there is evidence in the repo/work history. The plan is to use Kiro Crew first, specs and steering, one agent, and a practical quality-check hook if time permits.

## 7. Bonus prizes (check eligibility and requirements)

The official pages list:
- Best Startup Project: founder confirmation, LinkedIn profile, startup website.
- Best Student Project: every team member must be a student at a recognized institution; student details and possible proof required.
- Best Ghost of Kiroween Past: entrant must have registered for Kiroween 2025; Devpost verifies.
- Best Kiro Crew App: separate public GitHub repository for the Kiro Crew app and a write-up of its features/functionality.
- Social Blitz: public social post during the submission period; post must begin with `#KiroweenHackathon26`, discuss favorite Kiro feature/how it changed development, and link must be supplied.
- Bonus Blog: public third-party blog post about Kiro and the project, published during the submission period, explicitly mentioning Kiroween 2026; provide link.
- Best Demo: eligible submissions are considered based on Presentation criterion (top 10% overall per rules).

A project may win one Overall Prize or one Category Prize, plus any number of eligible bonus prizes. Verify full details in the official rules.

## 8. EduChimera competition strategy

### Potential Impact
Show the specific secondary-school teaching/learning problem and the teacher's ability to identify where students struggle.

### Technological Implementation
Show actual Kiro-driven development: specs, steering, task planning, a useful hook, disciplined iteration, and source-grounded AI generation. Do not overstate Kiro usage.

### Design
Make the teacher workflow and student assessment experience coherent and polished. A beautiful dashboard without functioning workflows is not enough.

### Innovation
Lead with the combination of source-grounded assessment generation, teacher review of exact evidence, automatic scoring, and concept-level learning gap diagnosis.

### Presentation
A concise demo story:
1. Teacher uploads a lesson and attaches a video.
2. EduChimera generates questions with supporting passages.
3. Teacher reviews and publishes.
4. Student studies and takes the assessment.
5. System scores the attempt and identifies a weak concept.
6. Student receives a focused revision recommendation.

## 9. Sources

See `09_SOURCE_LINKS_AND_EVIDENCE.md` for the official URLs and what was verified.
