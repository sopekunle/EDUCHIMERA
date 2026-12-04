-- Migration 008: Fix questions.source_chunk_id foreign key
--
-- Problem: questions.source_chunk_id references source_chunks(id) with no
-- ON DELETE action, so it defaults to NO ACTION (RESTRICT). When the
-- process-file and save-text routes delete a lesson's source_chunks to rebuild
-- the index, Postgres refuses the delete with error 23503 (foreign key
-- violation) if any question already references one of those chunks.
-- The routes then fall through to the insert, which hits the
-- UNIQUE(lesson_id, chunk_index) constraint (old rows still present) and
-- fails with 23505. Both errors were previously swallowed, so the teacher
-- saw a false "success" or the "could not be indexed" banner.
--
-- Fix: change the FK action to ON DELETE SET NULL. When a source_chunk row
-- is deleted, any question that references it has its source_chunk_id set to
-- NULL automatically. The question itself is preserved; only the chunk link
-- is cleared. The generate route re-links questions to chunks on the next
-- generation run.
--
-- This migration is safe to run on the live database: it only changes the
-- constraint behaviour and does not modify any row data.

ALTER TABLE questions
  DROP CONSTRAINT IF EXISTS questions_source_chunk_id_fkey;

ALTER TABLE questions
  ADD CONSTRAINT questions_source_chunk_id_fkey
    FOREIGN KEY (source_chunk_id)
    REFERENCES source_chunks(id)
    ON DELETE SET NULL;
