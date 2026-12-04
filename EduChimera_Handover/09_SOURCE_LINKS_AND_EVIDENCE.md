# 09 — Source Links & Evidence Register

This register separates official published information from details taken from the user's screenshots and project decisions.

## A. Official Kiroween / Devpost sources

### 1. Official rules
https://kiroween.devpost.com/rules

Used to verify:
- Registration and submission dates.
- Kiro-use requirement and insufficient-use disqualification warning.
- Four project categories.
- New-project requirement and disclosure of pre-existing code.
- Working application requirement.
- Public GitHub repo and open-source license requirement.
- `.kiro/` must be in the root and not gitignored.
- Public YouTube demo video under 3 minutes.
- Kiro usage write-up.
- Judging stages and five equally weighted criteria.
- Bonus prize requirements.

### 2. Main event page
https://kiroween.devpost.com/

Used to verify:
- Event theme and overview.
- Category descriptions.
- Submission highlights.
- Judging criteria summary.
- Submission deadline shown as December 4, 2026 at 2:00 PM Pacific Time.

### 3. Resources page
https://kiroween.devpost.com/resources

The user's screenshot showed:
- 4,000 free Kiro credits request.
- Request deadline: December 1, 2026 at 12:00 PM Pacific Time.
- Credit redemption deadline: December 4, 2026.
- Credits expire December 31, 2026 at 11:59 PM Pacific Time.
- Kiro account and Kiro user ID or AWS account ID requirement.
- Identity verification via Didit.
- Review/distribution estimate of 48 business hours.
- One-time grant; no additional credits.
- Instructions for redeeming credit code.

Re-open this page for current information; the credit-request window may be closed.

## B. Kiro Crew technical sources

### 4. Kiro Crew configuration documentation (repository)
https://github.com/kirodotdev/KiroCrew/blob/main/src/kiro_crew/docs/configuration.md

Used to check:
- ACP backend selection.
- Alternative harness names available in the documented build.
- The distinction between the ACP provider and selected harness.

### 5. Kiro Crew install guide
https://github.com/kirodotdev/KiroCrew/blob/main/docs/guides/install.md

Used to check:
- Default Kiro/kiro-cli ACP setup.
- Installation and platform requirements.

### 6. Kiro Crew local and hosted models guide
https://github.sousou.cyou/kirodotdev/KiroCrew/blob/main/docs/guides/local-and-hosted-models.md

Used as an additional reference for:
- External model/provider configuration through OpenCode, Pi, or goose.
- Kiro Crew orchestrates the ACP harness; the harness owns its provider credentials.

Prefer the official Kiro Crew repository documentation if mirrors differ.

## C. User-provided evidence

### 7. Credit request form screenshot
The user supplied a screenshot showing the Kiro credits request form, including:
- Requesting credits for the hackathon project.
- A requirement for a 2–3 sentence project description.
- Kiro User ID or AWS User ID.
- Category field.
- Identity verification agreement.

### 8. Kiroween resources screenshot
The user supplied a screenshot of the Devpost Resources page with credit request and redemption information.

### 9. Credit rejection email screenshot
The user supplied a screenshot showing that the request was rejected because the project description was too short or not specific enough. The exact text entered was “Frankenstein.” The email explicitly stated the decision was not because credits ran out.

### 10. Kiro Crew plan pasted by user
Kiro Crew reported the proposed stack, milestones, dependencies, and first task. See `07_CURRENT_KIRO_CREW_PLAN_AND_STATUS.md`.

## D. Project decisions from the conversation

The user explicitly selected:
- EduChimera as the project name.
- Secondary school as the audience.
- Both YouTube/HTTPS and MP4 video support.
- Both quizzes and tests/examinations.
- Solo development on Windows.
- Kiro Crew first; Kiro IDE optional.
- Use Kiro's free model.
- A 24-hour build target.
- Demo Mode first because no external credentials were ready.
- One agent and small, sequential tasks.
- The Frankenstein category.

## E. Reverification notes

Before the final submission:
- Re-open official rules and event page.
- Confirm submission deadline and all form fields.
- Confirm whether a rejected Kiro credit request can be corrected after the credit request deadline.
- Confirm Kiro Crew version and which ACP harnesses are enabled in the user's actual installation.
- Confirm the actual repo and `.kiro` files rather than relying on a pasted status report.
