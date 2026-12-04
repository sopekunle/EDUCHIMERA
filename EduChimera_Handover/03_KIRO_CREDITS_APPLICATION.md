# 03 — Kiroween Kiro Credits: Form, Requirements & Rejection

This document records the information visible in the user's screenshots and messages. It does not contain the user's private account identifiers or credentials.

## 1. Credit request details shown in the screenshots

The Kiroween 2026 Resources page and Credits Request Form showed:
- Participants could request **4,000 free Kiro credits** for the hackathon Submission Period.
- Credit requests were not guaranteed; distribution was described as first-come, first-served while supplies lasted.
- One code per entrant.
- Credits have no cash value and cannot be redeemed for currency.
- A Kiro account is required.
- The request form requires a Kiro user ID or AWS account ID associated with the Kiro login.
- The entrant must be officially registered and eligible for the hackathon.
- The category must be selected and the project must be described in 2–3 sentences.
- Identity verification is required; the screenshots describe a selfie and government-issued ID check handled by Didit on Devpost's behalf.
- The form agreement says the entrant is only eligible to receive credits if identity verification is approved.
- The Resources screenshot says requests are reviewed and sent within 48 business hours.
- Credit request deadline shown: Tuesday, December 1, 2026 at 12:00 PM Pacific Time.
- Credits had to be redeemed by Friday, December 4, 2026.
- Redeemed credits expire December 31, 2026 at 11:59 PM Pacific Time.

As of 2 December 2026, the credit-request deadline shown in the screenshot had passed. The hackathon project-submission deadline was later (December 4, 2026 at 2:00 PM Pacific Time). Do not assume the credit form can still be resubmitted; ask the hackathon manager.

## 2. What the user entered and why the request was rejected

The user shared a screenshot of the credit request form and a rejection email from Devpost Credits.

The rejection email explicitly said:
- The request was **not approved because the project description was too short or not specific enough**.
- The form asks for 2–3 sentences about what is being built.
- The submitted description shown in the email was only: **“Frankenstein”**.
- The email said the decision was not because credits ran out.

This means the category was entered as the project description rather than describing the project.

## 3. Corrected 3-sentence project description

If the organizer allows a corrected application, use this description in the field asking for category and a 2–3 sentence project description:

> **Frankenstein** — I am building EduChimera, an AI-powered learning platform for Nigerian secondary schools that combines teacher-uploaded lesson notes and videos with AI-assisted lesson processing, assessments, and learning analytics. Teachers can turn their materials into source-grounded summaries and quizzes, review the questions and supporting passages, and publish lessons for students to study and complete assessments. The platform grades submissions and identifies concept-level learning gaps, then recommends targeted revision so teachers can see where students need help and students know what to study next.

This is three sentences and explicitly states:
- Category: Frankenstein.
- Project name.
- Target audience.
- What technologies/capabilities are combined.
- Teacher workflow.
- Student workflow.
- Assessment and learning analytics value.

Do not claim features are already built; this is a description of what the entrant plans to build.

## 4. Form fields visible in the screenshot

The form asked for:
- First name (as shown on Devpost profile).
- Last name (as shown on Devpost profile).
- Devpost email (must be registered for the hackathon).
- Devpost profile URL (format `devpost.com/username`).
- Country of residence.
- Whether the entrant has a Kiro User ID or AWS User ID.
- The corresponding Kiro user ID or AWS account ID.
- Hackathon category and 2–3 sentence project description.
- Agreement to the identity verification process.

The screenshot showed the user had filled the fields and checked the identity-verification agreement. This handover intentionally omits the user's email, profile URL, Kiro user ID, and other account-specific identifiers.

## 5. Identity and account checks

Before any resubmission or follow-up:
- Devpost profile name should match government-issued ID exactly, as the Resources page warned.
- Verify the correct Kiro user ID or AWS account ID from the official Kiro/AWS instructions.
- Never paste API keys, passwords, identity documents, or full private account identifiers into ChatGPT prompts.
- Use the official Didit verification flow reached from the credit process; do not send identity documents to unofficial contacts.

## 6. Suggested organizer follow-up

The user can ask the hackathon manager whether a corrected project description can still be accepted after the original request was rejected. The Resources page says disputes should be escalated through the hackathon manager.

Suggested message:

> Hello Kiroween team,
>
> I submitted a request for the 4,000 Kiro credits, but it was declined because my project description was too short. I understand the issue: I entered only the category name instead of describing my project.
>
> My project is EduChimera, a Frankenstein-category AI-assisted learning platform for Nigerian secondary schools. It combines teacher-uploaded lesson materials and video, source-grounded AI assessment generation, student quizzes/tests, automatic grading, and concept-level learning gap analysis.
>
> Is there any possibility of correcting or resubmitting the project description, or has the credit-request window closed?
>
> Thank you.

Official event page currently lists the hackathon manager contact; verify the current contact on the official Devpost page before sending.

## 7. Important separation

- **Kiro coding model credits** help the developer use Kiro to build the app.
- **EduChimera runtime AI API** is separate. If the application itself calls an external AI provider to generate lesson material, that provider may require separate credentials/billing.
- A Demo Mode can allow the product to be built and demonstrated before runtime AI credentials are available.
