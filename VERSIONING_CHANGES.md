# Attempt-Question Versioning Implementation

## Summary
Implemented comprehensive attempt-to-question version locking so that:
1. Each attempt is bound to the exact question set it started with
2. Mid-attempt PDF replacement doesn't switch students to a new quiz
3. Results display the correct question count and text from the attempt's snapshot
4. Upload activation happens atomically before retiring old content

## Changes Made

### Database (Migration 011)
**File**: `supabase/migrations/011_attempt_question_versioning.sql`

- **New table**: `attempt_questions` — snapshots which questions belong to each attempt
  - `attempt_id` → `attempts.id` (cascade delete)
  - `question_id` → `questions.id` (cascade delete)
  - Primary key: `(attempt_id, question_id)`
  - RLS: students read/insert only their own attempt snapshots

- **Backfill**: Existing attempts without snapshots get current `is_current=true` questions

### Quiz Page — Question Snapshot on Start
**File**: `src/app/student/quiz/[id]/page.tsx`

**New attempt flow**:
1. Fetch `is_current=true` questions
2. Create attempt record
3. Insert snapshot: `attempt_questions` rows linking attempt to those questions

**Resume flow**:
1. Fetch from `attempt_questions` join (not `questions.is_current=true`)
2. Serve the snapshot regardless of whether questions are still current
3. Prevents mid-attempt replacement from switching the quiz

### Results Page — Denominator from Snapshot
**File**: `src/app/student/results/[id]/page.tsx`

**Before**: Fetched all questions for the assessment, causing incorrect "X of Y" after replacement

**After**: Fetches from `attempt_questions` join to get the exact set the attempt used
- Denominator = snapshot length (not current question count)
- Shows correct question text even if questions were marked stale

### Learning Gap — Snapshot Consistency
**File**: `src/app/api/learning-gap/route.ts`

**Before**: Fetched questions directly from `questions` table

**After**: Fetches from `attempt_questions` join so gap analysis uses the same questions the student answered

### Upload Route — Atomic Activation
**File**: `src/app/api/lessons/process-file/route.ts`

**Before (unsafe)**:
1. Stage new file + chunks
2. Delete old storage/files ❌
3. Mark questions stale ❌
4. Activate new source

If step 4 failed, old source was deleted and old questions were stale.

**After (safe)**:
1. Stage new file + chunks
2. **Activate new source** (lessons.active_file_id = new)
3. Only after success: mark questions stale
4. Only after success: delete old storage/files

If step 2 fails, staged file is cleaned up. Old source remains active and intact.

### Teacher Lesson View — Current Questions Only
**File**: `src/app/teacher/lessons/[id]/page.tsx`

Added `.eq('is_current', true)` filter so workspace shows only the active question set, not historical versions.

### Tests
**File**: `src/test/staged-replacement.test.ts`

Replaced placeholders with 5 behavioral tests:
1. New attempt snapshots is_current=true questions
2. Resumed attempt fetches from snapshot, not current
3. Results denominator comes from snapshot
4. Activation happens before marking stale/deleting old files
5. Teacher view filters to current questions only

**Result**: 390/390 tests pass, typecheck clean

## Migration Order
1. Apply `010_question_versioning.sql` (adds `is_current` column)
2. Apply `011_attempt_question_versioning.sql` (adds `attempt_questions` table, backfills existing attempts)

## Browser Test Plan
After applying both migrations:

1. **New attempt** — Start a quiz, verify questions load
2. **Resume attempt** — Refresh mid-quiz, verify same questions
3. **Replace during attempt** — Upload new PDF while student has in-progress attempt, verify:
   - In-progress student sees original questions when resuming
   - New students starting after upload see new questions
4. **Results after replacement** — Submit attempt, then upload new PDF, verify:
   - Results show original question count ("X of 5" not "X of 7")
   - Question text matches what was answered
5. **Teacher view** — After replacement, verify workspace shows only new questions (not old + new)

## Safety Properties
✅ Attempts are version-locked via snapshot
✅ Mid-attempt replacement doesn't switch quiz
✅ Results show correct denominator and question text
✅ Upload activation is atomic (old source preserved on failure)
✅ All DB operations checked; errors return accurate failures
✅ 390/390 tests pass, typecheck clean
