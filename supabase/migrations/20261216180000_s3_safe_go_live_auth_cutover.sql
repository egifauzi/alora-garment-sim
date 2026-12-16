-- ============================================================================
-- ALORA GARMENT SIM — S3 SAFE GO-LIVE AUTH CUTOVER & PROFILE HARDENING
-- Idempotent migration (preserves demo ledger & PIN login while flags = FALSE).
-- NEVER auto-enables require_authenticated_rpc; Phase 2 cutover requires an
-- active Owner account in both auth.users & public.profiles.
-- ============================================================================

-- 1. Ensure multi-warehouse profile columns & search_path-hardened RLS helpers
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS default_warehouse_id TEXT,
  ADD COLUMN IF NOT EXISTS assigned_warehouse_ids TEXT[] NOT NULL DEFAULT '{}'::TEXT[];

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.has_capability(target_role TEXT)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE
      AND (role = target_role OR target_role = ANY(extra_capabilities))
  );
$$;

-- 2. Private PIN scrubber for authenticated cloud ledger writes
CREATE OR REPLACE FUNCTION alora_demo.scrub_dataset_pins(p_dataset JSONB)
RETURNS JSONB
LANGUAGE SQL
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN p_dataset ? 'users' AND jsonb_typeof(p_dataset -> 'users') = 'array' THEN
      jsonb_set(
        p_dataset,
        '{users}',
        COALESCE(
          (
            SELECT jsonb_agg(
              CASE
                WHEN jsonb_typeof(elem) = 'object' THEN elem || '{"pinCode": ""}'::JSONB
                ELSE elem
              END
            )
            FROM jsonb_array_elements(p_dataset -> 'users') AS elem
          ),
          '[]'::JSONB
        ),
        TRUE
      )
    ELSE p_dataset
  END;
$$;

-- 3. Security gate status RPC with Auth Cutover readiness visibility
CREATE OR REPLACE FUNCTION public.get_security_gate_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp
AS $$
DECLARE
  v_gate alora_demo.security_gate%ROWTYPE;
  v_auth_owner_count INTEGER := 0;
BEGIN
  SELECT * INTO v_gate FROM alora_demo.security_gate WHERE gate_id = 'primary';

  SELECT COUNT(*)::INTEGER
  INTO v_auth_owner_count
  FROM public.profiles p
  JOIN auth.users au ON au.id = p.id
  WHERE p.role = 'owner'
    AND p.is_active = TRUE;

  RETURN jsonb_build_object(
    'goLiveLocked', COALESCE(v_gate.go_live_locked, FALSE),
    'requireAuthenticatedRpc', COALESCE(v_gate.require_authenticated_rpc, FALSE),
    'lockedAt', v_gate.locked_at,
    'lockedBy', v_gate.locked_by,
    'authOwnerCount', COALESCE(v_auth_owner_count, 0),
    'authCutoverReady', COALESCE(v_auth_owner_count, 0) >= 1
  );
END;
$$;

-- 4. Server-authoritative authenticated profile RPC for S3b client verification
CREATE OR REPLACE FUNCTION public.get_authenticated_profile()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_uid
    AND is_active = TRUE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'id', v_profile.id,
    'email', v_profile.email,
    'username', v_profile.username,
    'fullName', v_profile.full_name,
    'role', v_profile.role,
    'extraCapabilities', COALESCE(to_jsonb(v_profile.extra_capabilities), '[]'::JSONB),
    'defaultWarehouseId', v_profile.default_warehouse_id,
    'assignedWarehouseIds', COALESCE(to_jsonb(v_profile.assigned_warehouse_ids), '[]'::JSONB),
    'isActive', v_profile.is_active
  );
END;
$$;

-- 5. Pre-flight guarded Go-Live security cutover toggle + safe Phase 1 demo lock
CREATE OR REPLACE FUNCTION alora_demo.set_go_live_security_mode(
  p_go_live_locked BOOLEAN,
  p_require_authenticated BOOLEAN DEFAULT TRUE,
  p_actor TEXT DEFAULT 'Owner Cutover'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp
AS $$
DECLARE
  v_locked BOOLEAN := COALESCE(p_go_live_locked, FALSE);
  v_req_auth BOOLEAN := COALESCE(p_require_authenticated, TRUE);
  v_actor TEXT := COALESCE(NULLIF(btrim(p_actor), ''), 'Owner Cutover');
BEGIN
  IF v_req_auth THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.profiles p
      JOIN auth.users au ON au.id = p.id
      WHERE p.role = 'owner'
        AND p.is_active = TRUE
    ) THEN
      RAISE EXCEPTION 'CUTOVER_BLOCKED_NO_AUTH_OWNER: Siapkan minimal 1 akun Owner di Supabase Auth & public.profiles sebelum mengunci akses RPC anonim.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  INSERT INTO alora_demo.security_gate (
    gate_id, go_live_locked, require_authenticated_rpc, locked_at, locked_by
  )
  VALUES (
    'primary',
    v_locked,
    v_req_auth,
    CASE WHEN v_locked THEN NOW() ELSE NULL END,
    CASE WHEN v_locked THEN v_actor ELSE NULL END
  )
  ON CONFLICT (gate_id) DO UPDATE
  SET go_live_locked = EXCLUDED.go_live_locked,
      require_authenticated_rpc = EXCLUDED.require_authenticated_rpc,
      locked_at = EXCLUDED.locked_at,
      locked_by = EXCLUDED.locked_by;

  RETURN public.get_security_gate_status();
END;
$$;

CREATE OR REPLACE FUNCTION alora_demo.set_demo_reset_lock(
  p_locked BOOLEAN,
  p_actor TEXT DEFAULT 'Owner Demo Lock'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp
AS $$
BEGIN
  RETURN alora_demo.set_go_live_security_mode(COALESCE(p_locked, FALSE), FALSE, p_actor);
END;
$$;

-- 6. Server-derived actor_role & PIN scrubbing in save_demo_shared_ledger + record_audit_log
CREATE OR REPLACE FUNCTION public.save_demo_shared_ledger(
  p_expected_version BIGINT,
  p_expected_reset_epoch BIGINT,
  p_dataset JSONB,
  p_actor_name TEXT,
  p_actor_role TEXT,
  p_action_label TEXT DEFAULT 'LEDGER_SAVE'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp
AS $$
DECLARE
  v_actor_name TEXT := btrim(COALESCE(p_actor_name, ''));
  v_actor_role TEXT := btrim(COALESCE(p_actor_role, ''));
  v_req_auth BOOLEAN := FALSE;
  v_profile_role TEXT;
  v_dataset JSONB := p_dataset;
  v_row alora_demo.shared_ledger%ROWTYPE;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

  SELECT COALESCE(require_authenticated_rpc, FALSE)
  INTO v_req_auth
  FROM alora_demo.security_gate
  WHERE gate_id = 'primary';

  IF COALESCE(v_req_auth, FALSE) THEN
    SELECT role INTO v_profile_role
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE;
    IF v_profile_role IS NULL THEN
      RAISE EXCEPTION 'GO_LIVE_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    v_actor_role := v_profile_role;
    v_dataset := alora_demo.scrub_dataset_pins(p_dataset);
  END IF;

  IF v_actor_name = '' THEN
    RAISE EXCEPTION 'actor_name must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_actor_role NOT IN (
    'owner', 'admin_finance', 'koordinator_produksi',
    'admin_gudang', 'admin_produksi', 'admin_inventory'
  ) THEN
    RAISE EXCEPTION 'Invalid actor_role: %', COALESCE(p_actor_role, '<NULL>') USING ERRCODE = '22023';
  END IF;
  IF NOT alora_demo.is_valid_alora_dataset(v_dataset) THEN
    RAISE EXCEPTION 'Invalid AloraDataset payload' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_row FROM alora_demo.shared_ledger WHERE ledger_id = 'primary' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', FALSE, 'code', 'UNINITIALIZED'); END IF;
  IF v_row.reset_epoch IS DISTINCT FROM p_expected_reset_epoch THEN
    RETURN jsonb_build_object(
      'ok', FALSE, 'code', 'RESET_EPOCH_CHANGED',
      'currentVersion', v_row.version, 'currentResetEpoch', v_row.reset_epoch,
      'currentPreset', v_row.preset, 'updatedByName', v_row.updated_by_name,
      'lastActionLabel', v_row.last_action_label, 'updatedAt', v_row.updated_at
    );
  END IF;
  IF v_row.version IS DISTINCT FROM p_expected_version THEN
    RETURN jsonb_build_object(
      'ok', FALSE, 'code', 'VERSION_CONFLICT',
      'currentVersion', v_row.version, 'currentResetEpoch', v_row.reset_epoch,
      'currentPreset', v_row.preset, 'updatedByName', v_row.updated_by_name,
      'lastActionLabel', v_row.last_action_label, 'updatedAt', v_row.updated_at
    );
  END IF;

  UPDATE alora_demo.shared_ledger
  SET dataset_json = v_dataset,
      version = v_row.version + 1,
      updated_by_name = v_actor_name,
      updated_by_role = v_actor_role,
      last_action_label = COALESCE(NULLIF(btrim(p_action_label), ''), 'LEDGER_SAVE'),
      updated_at = NOW()
  WHERE ledger_id = 'primary'
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'ok', TRUE, 'code', 'SAVED', 'version', v_row.version,
    'resetEpoch', v_row.reset_epoch, 'preset', v_row.preset, 'updatedAt', v_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_audit_log(
  actor_name TEXT,
  actor_role TEXT,
  action_code TEXT,
  entity_type TEXT,
  entity_id TEXT,
  summary TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp
AS $$
DECLARE
  v_actor_name TEXT := btrim(COALESCE(actor_name, ''));
  v_actor_role TEXT := btrim(COALESCE(actor_role, ''));
  v_action_code TEXT := btrim(COALESCE(action_code, ''));
  v_entity_type TEXT := btrim(COALESCE(entity_type, ''));
  v_entity_id TEXT := btrim(COALESCE(entity_id, ''));
  v_summary TEXT := btrim(COALESCE(summary, ''));
  v_req_auth BOOLEAN := FALSE;
  v_profile_role TEXT;
  v_new_id UUID;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

  SELECT COALESCE(require_authenticated_rpc, FALSE)
  INTO v_req_auth
  FROM alora_demo.security_gate
  WHERE gate_id = 'primary';

  IF COALESCE(v_req_auth, FALSE) THEN
    SELECT role INTO v_profile_role
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = TRUE;
    IF v_profile_role IS NULL THEN
      RAISE EXCEPTION 'GO_LIVE_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
    v_actor_role := v_profile_role;
  END IF;

  IF v_actor_name = '' THEN
    RAISE EXCEPTION 'actor_name must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_actor_role NOT IN (
    'owner', 'admin_finance', 'koordinator_produksi',
    'admin_gudang', 'admin_produksi', 'admin_inventory'
  ) THEN
    RAISE EXCEPTION 'Invalid actor_role: %', COALESCE(actor_role, '<NULL>') USING ERRCODE = '22023';
  END IF;
  IF v_action_code = '' THEN
    RAISE EXCEPTION 'action_code must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_entity_type = '' THEN
    RAISE EXCEPTION 'entity_type must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_entity_id = '' THEN
    RAISE EXCEPTION 'entity_id must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_summary = '' THEN
    RAISE EXCEPTION 'summary must not be empty' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_logs (
    actor_name, actor_role, action_code, entity_type, entity_id, summary
  )
  VALUES (
    v_actor_name, v_actor_role, v_action_code, v_entity_type, v_entity_id, v_summary
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

-- 7. Strict privilege matrix
REVOKE ALL ON FUNCTION alora_demo.scrub_dataset_pins(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.set_go_live_security_mode(BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.set_demo_reset_lock(BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_security_gate_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_security_gate_status() TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_authenticated_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_authenticated_profile() TO authenticated;

REVOKE ALL ON FUNCTION public.save_demo_shared_ledger(BIGINT, BIGINT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_demo_shared_ledger(BIGINT, BIGINT, JSONB, TEXT, TEXT, TEXT) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
