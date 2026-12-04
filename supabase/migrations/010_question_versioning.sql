-- Migration 010: Question versioning for safe source replacement
--
-- Problem: Deleting questions when a teacher uploads a new source breaks student
-- history. attempt_answers references questions via ON DELETE CASCADE, so the
-- results page cannot display prior scores or the specific questions/answers
-- a student saw. In-progress attempts are also stranded.
--
-- Solution: Add `is_current` flag to questions. When a source is replaced:
--   - Old questions are marked `is_current = false` (not deleted)
--   - New quiz route serves only `is_current = true` questions
--   - Results route reads all questions (regardless of is_current) so prior
--     attempts display correctly
--
-- Safe to run on a live database: adds a nullable column with a default; no
-- existing row data is changed. The route handles the flag from this point forward.

ALTER TABLE questions
  ADD COLUMN IF NOT EXISTS is_current boolean NOT NULL DEFAULT true;

-- Index for the common quiz query (assessment_id + is_current)
CREATE INDEX IF NOT EXISTS idx_questions_current
  ON questions(assessment_id, is_current)
  WHERE is_current = true;

