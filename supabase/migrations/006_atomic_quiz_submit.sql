-- =============================================================================
-- Migration 006: atomic quiz submission to prevent concurrent-write races
--
-- Problem: Two concurrent submissions can:
--   1. Both write attempt_answers (upsert)
--   2. One claims the attempt (status='submitted')
--   3. The other sees count=0 and returns 409, but its answers already overwrote
--      the winner's answers.
--
-- Fix: Atomically claim, write answers, and update score in a single transaction.
--
-- The function finalize_attempt_submission() runs with SECURITY DEFINER so it
-- bypasses RLS entirely. The caller (service-role route) has already verified
-- ownership, enrollment, and deadline compliance.
-- =============================================================================

CREATE OR REPLACE FUNCTION finalize_attempt_submission(
  p_attempt_id UUID,
  p_answers JSONB,  -- array of {question_id, selected_answer, is_correct}
  p_score_pct NUMERIC,
  p_expected_status TEXT DEFAULT 'in_progress'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_updated_rows INT;
  v_answer JSONB;
BEGIN
  -- 1. Atomic claim: attempt to transition from expected_status → 'submitted'.
  --    Only one concurrent request succeeds; others get v_updated_rows = 0.
  UPDATE public.attempts
  SET
    status = 'submitted',
    submitted_at = NOW(),
    score_pct = p_score_pct
  WHERE id = p_attempt_id
    AND status = p_expected_status;

  GET DIAGNOSTICS v_updated_rows = ROW_COUNT;

  IF v_updated_rows = 0 THEN
    -- Attempt was already finalized by a concurrent request.
    RETURN jsonb_build_object(
      'success', false,
      'error', 'already_finalized'
    );
  END IF;

  -- 2. Write answer rows — this runs only if the claim succeeded above.
  --    Use INSERT ... ON CONFLICT DO UPDATE so retries are idempotent.
  FOR v_answer IN SELECT * FROM jsonb_array_elements(p_answers)
  LOOP
    INSERT INTO public.attempt_answers (attempt_id, question_id, selected_answer, is_correct)
    VALUES (
      p_attempt_id,
      (v_answer->>'question_id')::UUID,
      v_answer->>'selected_answer',
      (v_answer->>'is_correct')::BOOLEAN
    )
    ON CONFLICT (attempt_id, question_id)
    DO UPDATE SET
      selected_answer = EXCLUDED.selected_answer,
      is_correct = EXCLUDED.is_correct;
  END LOOP;

  -- Success: attempt was claimed and answers written atomically.
  RETURN jsonb_build_object(
    'success', true,
    'score_pct', p_score_pct
  );
END;
$$;

-- Only the server-side service_role may call this function.
-- Granting to authenticated would let any signed-in user call it directly via PostgREST
-- with a forged attempt ID, forged answers, and a forged score, bypassing all API
-- ownership and grading checks. The p_expected_status parameter makes this worse:
-- a caller could choose any status to match and finalize an attempt they don't own.
REVOKE EXECUTE ON FUNCTION finalize_attempt_submission(UUID, JSONB, NUMERIC, TEXT) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION finalize_attempt_submission(UUID, JSONB, NUMERIC, TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION finalize_attempt_submission(UUID, JSONB, NUMERIC, TEXT) FROM authenticated;
GRANT  EXECUTE ON FUNCTION finalize_attempt_submission(UUID, JSONB, NUMERIC, TEXT) TO service_role;
