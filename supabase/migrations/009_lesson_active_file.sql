-- Migration 009: Add active_file_id to lessons
--
-- Problem: /api/ai/generate concatenates all lesson_files rows for a lesson,
-- so uploading a new file silently adds its content to every future generation
-- run without the teacher knowing.
--
-- Fix: a nullable FK on lessons pointing to the lesson_file whose
-- extracted_text is used as the sole source for AI generation.
--
--   active_file_id = NULL  → use lessons.pasted_text only (default)
--   active_file_id = <id>  → use that lesson_file.extracted_text exclusively
--
-- ON DELETE SET NULL: if the referenced file row is ever deleted, the lesson
-- falls back to pasted_text rather than breaking.
--
-- Safe to run on a live database: adds a nullable column with a default of
-- NULL, which does not touch any existing row data.

ALTER TABLE lessons
  ADD COLUMN IF NOT EXISTS active_file_id uuid
    REFERENCES lesson_files(id) ON DELETE SET NULL;
