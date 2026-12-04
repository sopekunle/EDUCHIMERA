-- =============================================================================
-- Migration 007: admin role + AI provider configuration tables
--
-- Changes:
--   1. Widens profiles.role constraint to include 'admin'.
--      Public sign-up trigger (003) already hard-codes 'student'; this change
--      only allows the value to exist — it does NOT grant promotion access to
--      any authenticated user or sign-up flow.
--
--   2. Creates ai_provider_configs — private table for one active AI provider
--      configuration per row. Credentials are stored as AES-256-GCM ciphertext
--      (hex). Plaintext credentials are NEVER stored here.
--
--   3. Creates ai_config_audit — append-only audit log for admin changes.
--      Credentials and their ciphertext are NEVER logged here.
--
--   4. Applies deny-by-default RLS on both tables. No authenticated-user
--      policies exist: only server-side service-role code may read/write,
--      after independently verifying admin role via auth.getUser().
--
-- DO NOT APPLY without owner review. See owner promotion snippet below.
-- =============================================================================

-- ---- 1. Widen profiles.role constraint -----------------------------------
ALTER TABLE profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check;

ALTER TABLE profiles
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('teacher', 'student', 'admin'));

-- ---- 2. AI provider configuration table ----------------------------------
CREATE TABLE IF NOT EXISTS ai_provider_configs (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider        text NOT NULL,          -- e.g. 'openai', 'anthropic', 'custom-openai'
  protocol        text NOT NULL           -- 'openai-compatible' | 'anthropic-messages'
                    CHECK (protocol IN ('openai-compatible', 'anthropic-messages')),
  base_url        text NOT NULL,          -- validated HTTPS URL; never localhost/private
  model           text NOT NULL,          -- model ID string (user-entered)
  encrypted_key   text,                   -- AES-256-GCM ciphertext as hex; NULL = no key set
  key_nonce       text,                   -- GCM nonce as hex (12 bytes)
  key_tag         text,                   -- GCM auth tag as hex (16 bytes)
  is_active       boolean NOT NULL DEFAULT false,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Only one row may be active at a time
CREATE UNIQUE INDEX IF NOT EXISTS ai_provider_configs_one_active
  ON ai_provider_configs (is_active)
  WHERE is_active = TRUE;

-- Enable RLS — deny all authenticated access; service-role bypasses RLS
ALTER TABLE ai_provider_configs ENABLE ROW LEVEL SECURITY;
-- No policies: service-role handles all access; anon/authenticated get nothing

-- ---- 3. Audit log --------------------------------------------------------
CREATE TABLE IF NOT EXISTS ai_config_audit (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id        uuid REFERENCES profiles(id) ON DELETE SET NULL,  -- nullable: audit survives account deletion
  config_id       uuid,                   -- nullable: may be a delete action
  action          text NOT NULL,          -- 'create' | 'update' | 'delete' | 'activate' | 'test'
  details         jsonb,                  -- safe metadata only; NEVER credential data
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE ai_config_audit ENABLE ROW LEVEL SECURITY;
-- No policies: service-role only

-- ---- 4. Atomic active-config switching function --------------------------
-- activate_ai_config(p_id) atomically deactivates the current active config
-- and activates the requested one in a single transaction.
-- Returns 'ok' on success, 'no_credential' if the target has no saved key,
-- 'not_found' if the config id does not exist.
-- SECURITY DEFINER so it runs with owner privileges; EXECUTE granted to
-- service_role only (same pattern as finalize_attempt_submission).
CREATE OR REPLACE FUNCTION activate_ai_config(p_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_has_key BOOLEAN;
BEGIN
  -- Verify the target exists and has a credential
  SELECT (encrypted_key IS NOT NULL) INTO v_has_key
    FROM public.ai_provider_configs WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  IF NOT v_has_key THEN
    RETURN 'no_credential';
  END IF;

  -- Atomically deactivate all, then activate the target
  UPDATE public.ai_provider_configs SET is_active = FALSE WHERE is_active = TRUE;
  UPDATE public.ai_provider_configs SET is_active = TRUE,
         updated_at = NOW() WHERE id = p_id;

  RETURN 'ok';
END;
$$;

REVOKE EXECUTE ON FUNCTION activate_ai_config(UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION activate_ai_config(UUID) TO service_role;

-- ---- Owner promotion snippet (run separately after choosing an account) ---
-- Replace <USER_UUID> with the auth.users.id of the account to promote.
-- Run this in Supabase SQL Editor as the project owner after migration 007.
-- Never run this via an application route or automated script.
--
-- UPDATE profiles SET role = 'admin' WHERE id = '<USER_UUID>';
-- -- Verify:
-- SELECT id, role, full_name FROM profiles WHERE id = '<USER_UUID>';

-- ---- 5. Transactional config upsert + audit --------------------------------
-- upsert_ai_config_with_audit performs the config INSERT or UPDATE and writes
-- the audit record in the same transaction so neither can succeed without the
-- other. Credential ciphertext, nonce, and tag are pre-computed by the server
-- and passed in already encrypted; plaintext keys are never present in SQL.
--
-- p_id:            existing config UUID (NULL = create new)
-- p_provider:      provider id string
-- p_protocol:      'openai-compatible' | 'anthropic-messages'
-- p_base_url:      fixed preset base URL
-- p_model:         model id string
-- p_encrypted_key: AES-256-GCM ciphertext as hex (NULL = preserve existing)
-- p_key_nonce:     GCM nonce hex (NULL = preserve existing)
-- p_key_tag:       GCM auth tag hex (NULL = preserve existing)
-- p_admin_id:      profiles.id of the acting admin (for audit)
-- p_is_active:     whether activation was requested (for audit details only;
--                  actual activation is still done via activate_ai_config())
--
-- Returns: JSONB {config_id, action}  or raises an exception on failure.
-- EXECUTE granted to service_role only.

CREATE OR REPLACE FUNCTION upsert_ai_config_with_audit(
  p_id            UUID,
  p_provider      TEXT,
  p_protocol      TEXT,
  p_base_url      TEXT,
  p_model         TEXT,
  p_encrypted_key TEXT,
  p_key_nonce     TEXT,
  p_key_tag       TEXT,
  p_admin_id      UUID,
  p_is_active     BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_config_id UUID;
  v_action    TEXT;
BEGIN
  IF p_id IS NOT NULL THEN
    -- Update existing row
    UPDATE public.ai_provider_configs
       SET provider   = p_provider,
           protocol   = p_protocol,
           base_url   = p_base_url,
           model      = p_model,
           encrypted_key = COALESCE(p_encrypted_key, encrypted_key),
           key_nonce     = COALESCE(p_key_nonce,     key_nonce),
           key_tag       = COALESCE(p_key_tag,       key_tag),
           updated_at    = NOW()
     WHERE id = p_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'config_not_found';
    END IF;

    v_config_id := p_id;
    v_action    := 'update';
  ELSE
    -- Insert new row (never active on creation)
    INSERT INTO public.ai_provider_configs
           (provider, protocol, base_url, model, encrypted_key, key_nonce, key_tag, is_active)
    VALUES (p_provider, p_protocol, p_base_url, p_model, p_encrypted_key, p_key_nonce, p_key_tag, FALSE)
    RETURNING id INTO v_config_id;

    v_action := 'create';
  END IF;

  -- Audit in same transaction — if this fails the whole transaction rolls back
  INSERT INTO public.ai_config_audit (admin_id, config_id, action, details)
  VALUES (p_admin_id, v_config_id, v_action,
          jsonb_build_object('provider', p_provider, 'protocol', p_protocol,
                             'model', p_model, 'is_active', p_is_active));

  RETURN jsonb_build_object('config_id', v_config_id, 'action', v_action);
END;
$$;

REVOKE EXECUTE ON FUNCTION upsert_ai_config_with_audit(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,UUID,BOOLEAN) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION upsert_ai_config_with_audit(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,UUID,BOOLEAN) TO service_role;

-- ---- 6. Transactional config delete + audit --------------------------------
-- delete_ai_config_with_audit deletes the config row and writes the audit
-- record in the same transaction. The active config cannot be deleted (guard
-- prevents accidentally removing the in-use config without a replacement).
--
-- Returns: 'ok' | 'not_found' | 'is_active'
-- EXECUTE granted to service_role only.

CREATE OR REPLACE FUNCTION delete_ai_config_with_audit(
  p_id       UUID,
  p_admin_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_active BOOLEAN;
BEGIN
  SELECT is_active INTO v_is_active
    FROM public.ai_provider_configs WHERE id = p_id;

  IF NOT FOUND THEN
    RETURN 'not_found';
  END IF;

  IF v_is_active THEN
    RETURN 'is_active';
  END IF;

  -- Delete first, then audit — both in this transaction
  DELETE FROM public.ai_provider_configs WHERE id = p_id;

  INSERT INTO public.ai_config_audit (admin_id, config_id, action, details)
  VALUES (p_admin_id, p_id, 'delete', '{}'::jsonb);

  RETURN 'ok';
END;
$$;

REVOKE EXECUTE ON FUNCTION delete_ai_config_with_audit(UUID, UUID) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION delete_ai_config_with_audit(UUID, UUID) TO service_role;

-- ---- 7. Combined save-and-activate RPC ------------------------------------
-- save_and_activate_ai_config() performs upsert, optional activation, and
-- an accurate audit record in a single transaction.
--
-- Checkbox semantics (p_activate):
--   TRUE  — save config fields AND activate this config as the active provider.
--           Credential is validated before any DML; RAISE EXCEPTION 'no_credential'
--           aborts the transaction if no key exists.
--   FALSE — save config fields only; activation state is unchanged.
--           The audit records the actual final is_active value of the row,
--           not the requested value. This means editing an already-active config
--           with p_activate=FALSE leaves it active, and the audit correctly
--           records is_active:true.
--
-- If p_activate=TRUE and no_credential: RAISE EXCEPTION rolls back all DML.
-- If p_activate=TRUE and config_not_found: RAISE EXCEPTION rolls back all DML.
-- A normal RETURN only happens on success.
--
-- Bug history: an earlier version used RETURN (not RAISE) on the no_credential
-- branch, which committed prior DML without an audit row. Fixed by:
--   1. Pre-DML credential validation (SELECT FOR UPDATE before any INSERT/UPDATE).
--   2. Belt-and-suspenders post-upsert re-check.
--   3. RAISE EXCEPTION on all refusal paths — not RETURN.
--
-- EXECUTE granted to service_role only.

CREATE OR REPLACE FUNCTION save_and_activate_ai_config(
  p_id            UUID,
  p_provider      TEXT,
  p_protocol      TEXT,
  p_base_url      TEXT,
  p_model         TEXT,
  p_encrypted_key TEXT,
  p_key_nonce     TEXT,
  p_key_tag       TEXT,
  p_admin_id      UUID,
  p_activate      BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_config_id      UUID;
  v_action         TEXT;
  v_activated      BOOLEAN := FALSE;
  v_existing_key   TEXT;
  v_final_has_key  BOOLEAN;
  v_final_active   BOOLEAN;
BEGIN
  -- ---- 1. Pre-DML credential check when activation is requested ----
  -- Validate BEFORE writing so a no_credential refusal rolls back nothing.
  IF p_activate THEN
    IF p_id IS NOT NULL THEN
      SELECT encrypted_key INTO v_existing_key
        FROM public.ai_provider_configs
       WHERE id = p_id
         FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'config_not_found';
      END IF;

      IF p_encrypted_key IS NULL AND v_existing_key IS NULL THEN
        RAISE EXCEPTION 'no_credential';
      END IF;
    ELSE
      IF p_encrypted_key IS NULL THEN
        RAISE EXCEPTION 'no_credential';
      END IF;
    END IF;
  END IF;

  -- ---- 2. Upsert the config row ----
  IF p_id IS NOT NULL THEN
    UPDATE public.ai_provider_configs
       SET provider      = p_provider,
           protocol      = p_protocol,
           base_url      = p_base_url,
           model         = p_model,
           encrypted_key = COALESCE(p_encrypted_key, encrypted_key),
           key_nonce     = COALESCE(p_key_nonce,     key_nonce),
           key_tag       = COALESCE(p_key_tag,       key_tag),
           updated_at    = NOW()
     WHERE id = p_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'config_not_found';
    END IF;

    v_config_id := p_id;
    v_action    := 'update';
  ELSE
    INSERT INTO public.ai_provider_configs
           (provider, protocol, base_url, model, encrypted_key, key_nonce, key_tag, is_active)
    VALUES (p_provider, p_protocol, p_base_url, p_model,
            p_encrypted_key, p_key_nonce, p_key_tag, FALSE)
    RETURNING id INTO v_config_id;

    v_action := 'create';
  END IF;

  -- ---- 3. Optional activation ----
  IF p_activate THEN
    -- Belt-and-suspenders: re-read the final row under lock
    SELECT (encrypted_key IS NOT NULL) INTO v_final_has_key
      FROM public.ai_provider_configs
     WHERE id = v_config_id
       FOR UPDATE;

    IF NOT v_final_has_key THEN
      RAISE EXCEPTION 'no_credential';
    END IF;

    UPDATE public.ai_provider_configs SET is_active = FALSE WHERE is_active = TRUE;
    UPDATE public.ai_provider_configs SET is_active = TRUE, updated_at = NOW()
     WHERE id = v_config_id;

    v_activated := TRUE;
  END IF;

  -- ---- 4. Audit with accurate final state ----
  -- Read actual is_active after all writes so the audit is never misleading.
  -- When p_activate=FALSE the row's activation is unchanged; we record what
  -- it actually is, not what was requested. This means editing an active config
  -- without requesting activation still records is_active:true in the audit.
  SELECT is_active INTO v_final_active
    FROM public.ai_provider_configs WHERE id = v_config_id;

  INSERT INTO public.ai_config_audit (admin_id, config_id, action, details)
  VALUES (p_admin_id, v_config_id, v_action,
          jsonb_build_object(
            'provider',   p_provider,
            'protocol',   p_protocol,
            'model',      p_model,
            'is_active',  v_final_active   -- actual committed state, not requested
          ));

  RETURN jsonb_build_object(
    'ok',        TRUE,
    'config_id', v_config_id,
    'action',    v_action,
    'activated', v_activated
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION save_and_activate_ai_config(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,UUID,BOOLEAN) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION save_and_activate_ai_config(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,UUID,BOOLEAN) TO service_role;
