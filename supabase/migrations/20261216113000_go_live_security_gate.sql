-- ============================================================================
-- ALORA GARMENT SIM — GO-LIVE SECURITY GATE & MULTI-WAREHOUSE DATASET VALIDATOR
-- Idempotent migration (DO NOT break active demo ledger when flags are FALSE).
-- Activate production lockdown ONLY from Supabase SQL Editor / service role:
--   SELECT alora_demo.set_go_live_security_mode(TRUE, TRUE, 'Owner Cutover');
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS alora_demo;
REVOKE ALL ON SCHEMA alora_demo FROM PUBLIC, anon, authenticated;

-- 1. Backward-compatible dataset validator (supports legacy 27-key & R25 multi-warehouse payloads)
CREATE OR REPLACE FUNCTION alora_demo.is_valid_alora_dataset(p_dataset JSONB)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT p_dataset IS NOT NULL
    AND jsonb_typeof(p_dataset) = 'object'
    AND (p_dataset ?& ARRAY[
      'users', 'companySettings', 'models', 'workers', 'fabricTypes', 'fabricMotifs',
      'fabricRolls', 'suratJalanReturs', 'spks', 'spkMotifs', 'remnantPermakStocks',
      'remnantPermakTxs', 'wasteLogs', 'sewingAssignments', 'buttoningAssignments',
      'qcInProcessLogs', 'qcInspections', 'steamEntries', 'fgBatches', 'fgUnits',
      'outboundLogs', 'customerReturns', 'inventoryItems', 'inventoryTransactions',
      'pieceRateLedger', 'payrollRuns', 'auditLogs'
    ])
    AND (NOT (p_dataset ? 'warehouses') OR jsonb_typeof(p_dataset -> 'warehouses') = 'array')
    AND (NOT (p_dataset ? 'warehouseTransfers') OR jsonb_typeof(p_dataset -> 'warehouseTransfers') = 'array');
$$;

-- 2. Security gate state table (strictly isolated in private schema `alora_demo`)
CREATE TABLE IF NOT EXISTS alora_demo.security_gate (
  gate_id TEXT PRIMARY KEY DEFAULT 'primary' CHECK (gate_id = 'primary'),
  go_live_locked BOOLEAN NOT NULL DEFAULT FALSE,
  require_authenticated_rpc BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  locked_by TEXT
);

ALTER TABLE alora_demo.security_gate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE alora_demo.security_gate FROM PUBLIC, anon, authenticated;

INSERT INTO alora_demo.security_gate (gate_id, go_live_locked, require_authenticated_rpc)
VALUES ('primary', FALSE, FALSE)
ON CONFLICT (gate_id) DO NOTHING;

-- 3. Private helper enforcing Go-Live auth & active profile membership
CREATE OR REPLACE FUNCTION alora_demo.assert_go_live_rpc_access(
  p_require_active_profile BOOLEAN DEFAULT FALSE
)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_require_auth BOOLEAN := FALSE;
  v_uid UUID;
BEGIN
  SELECT COALESCE(require_authenticated_rpc, FALSE)
  INTO v_require_auth
  FROM alora_demo.security_gate
  WHERE gate_id = 'primary';

  IF NOT COALESCE(v_require_auth, FALSE) THEN
    RETURN;
  END IF;

  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'GO_LIVE_AUTH_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_require_active_profile THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = v_uid
        AND is_active = TRUE
    ) THEN
      RAISE EXCEPTION 'GO_LIVE_AUTH_REQUIRED' USING ERRCODE = '42501';
    END IF;
  END IF;
END;
$$;

-- 4. Public read-only status RPC (callable by anon & authenticated)
CREATE OR REPLACE FUNCTION public.get_security_gate_status()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_gate alora_demo.security_gate%ROWTYPE;
BEGIN
  SELECT * INTO v_gate FROM alora_demo.security_gate WHERE gate_id = 'primary';
  RETURN jsonb_build_object(
    'goLiveLocked', COALESCE(v_gate.go_live_locked, FALSE),
    'requireAuthenticatedRpc', COALESCE(v_gate.require_authenticated_rpc, FALSE),
    'lockedAt', v_gate.locked_at,
    'lockedBy', v_gate.locked_by
  );
END;
$$;

-- 5. Privileged SQL Editor / service-role-only cutover toggle
CREATE OR REPLACE FUNCTION alora_demo.set_go_live_security_mode(
  p_go_live_locked BOOLEAN,
  p_require_authenticated BOOLEAN DEFAULT TRUE,
  p_actor TEXT DEFAULT 'Owner Cutover'
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_locked BOOLEAN := COALESCE(p_go_live_locked, FALSE);
  v_req_auth BOOLEAN := COALESCE(p_require_authenticated, TRUE);
  v_actor TEXT := COALESCE(NULLIF(btrim(p_actor), ''), 'Owner Cutover');
BEGIN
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

-- 6. Guarded Shared Ledger & Audit RPCs
CREATE OR REPLACE FUNCTION public.get_demo_shared_ledger()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_row alora_demo.shared_ledger%ROWTYPE;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(FALSE);
  SELECT * INTO v_row FROM alora_demo.shared_ledger WHERE ledger_id = 'primary';
  IF NOT FOUND THEN RETURN jsonb_build_object('initialized', FALSE); END IF;
  RETURN jsonb_build_object(
    'initialized', TRUE, 'dataset', v_row.dataset_json, 'preset', v_row.preset,
    'version', v_row.version, 'resetEpoch', v_row.reset_epoch,
    'updatedByName', v_row.updated_by_name, 'updatedByRole', v_row.updated_by_role,
    'lastActionLabel', v_row.last_action_label, 'updatedAt', v_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_demo_shared_ledger_meta()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_row RECORD;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(FALSE);
  SELECT preset, version, reset_epoch, updated_by_name, updated_by_role, last_action_label, updated_at
  INTO v_row FROM alora_demo.shared_ledger WHERE ledger_id = 'primary';
  IF NOT FOUND THEN RETURN jsonb_build_object('initialized', FALSE); END IF;
  RETURN jsonb_build_object(
    'initialized', TRUE, 'preset', v_row.preset,
    'version', v_row.version, 'resetEpoch', v_row.reset_epoch,
    'updatedByName', v_row.updated_by_name, 'updatedByRole', v_row.updated_by_role,
    'lastActionLabel', v_row.last_action_label, 'updatedAt', v_row.updated_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.init_demo_shared_ledger_if_empty(
  p_dataset JSONB,
  p_preset TEXT DEFAULT 'ringkas'
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_locked BOOLEAN := FALSE;
  v_preset TEXT;
BEGIN
  SELECT COALESCE(go_live_locked, FALSE)
  INTO v_locked
  FROM alora_demo.security_gate
  WHERE gate_id = 'primary';
  IF COALESCE(v_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'GO_LIVE_LOCKED');
  END IF;

  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

  IF NOT alora_demo.is_valid_alora_dataset(p_dataset) THEN
    RAISE EXCEPTION 'Invalid AloraDataset payload' USING ERRCODE = '22023';
  END IF;
  IF p_preset IS NULL OR p_preset NOT IN ('ringkas', 'kaya', 'kosong') THEN
    RAISE EXCEPTION 'Invalid demo preset: %', COALESCE(p_preset, '<NULL>') USING ERRCODE = '22023';
  END IF;
  v_preset := CASE WHEN p_preset = 'kosong' THEN NULL ELSE p_preset END;
  INSERT INTO alora_demo.shared_ledger (
    ledger_id, dataset_json, preset, version, reset_epoch,
    updated_by_name, updated_by_role, last_action_label
  )
  VALUES ('primary', p_dataset, v_preset, 1, 1, 'System Seed', 'owner', 'INIT_' || upper(p_preset))
  ON CONFLICT (ledger_id) DO NOTHING;
  RETURN public.get_demo_shared_ledger();
END;
$$;

CREATE OR REPLACE FUNCTION public.save_demo_shared_ledger(
  p_expected_version BIGINT,
  p_expected_reset_epoch BIGINT,
  p_dataset JSONB,
  p_actor_name TEXT,
  p_actor_role TEXT,
  p_action_label TEXT DEFAULT 'LEDGER_SAVE'
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_actor_name TEXT := btrim(COALESCE(p_actor_name, ''));
  v_actor_role TEXT := btrim(COALESCE(p_actor_role, ''));
  v_row alora_demo.shared_ledger%ROWTYPE;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

  IF v_actor_name = '' THEN
    RAISE EXCEPTION 'actor_name must not be empty' USING ERRCODE = '22023';
  END IF;
  IF v_actor_role NOT IN (
    'owner', 'admin_finance', 'koordinator_produksi',
    'admin_gudang', 'admin_produksi', 'admin_inventory'
  ) THEN
    RAISE EXCEPTION 'Invalid actor_role: %', COALESCE(p_actor_role, '<NULL>') USING ERRCODE = '22023';
  END IF;
  IF NOT alora_demo.is_valid_alora_dataset(p_dataset) THEN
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
  SET dataset_json = p_dataset, version = v_row.version + 1,
      updated_by_name = v_actor_name, updated_by_role = v_actor_role,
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

CREATE OR REPLACE FUNCTION public.reset_demo_shared_ledger(
  p_reset_key TEXT,
  p_preset TEXT,
  p_dataset JSONB,
  p_actor_name TEXT DEFAULT 'Pengelola Demo'
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_locked BOOLEAN := FALSE;
  v_row alora_demo.shared_ledger%ROWTYPE;
  v_next_version BIGINT;
  v_next_epoch BIGINT;
  v_preset TEXT;
  v_actor_name TEXT := COALESCE(NULLIF(btrim(p_actor_name), ''), 'Pengelola Demo');
BEGIN
  SELECT COALESCE(go_live_locked, FALSE)
  INTO v_locked
  FROM alora_demo.security_gate
  WHERE gate_id = 'primary';
  IF COALESCE(v_locked, FALSE) THEN
    RETURN jsonb_build_object('ok', FALSE, 'code', 'GO_LIVE_LOCKED');
  END IF;

  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

  IF NOT alora_demo.verify_reset_key(p_reset_key) THEN
    PERFORM pg_sleep(0.15);
    RETURN jsonb_build_object('ok', FALSE, 'code', 'INVALID_RESET_KEY');
  END IF;
  IF p_preset IS NULL OR p_preset NOT IN ('ringkas', 'kaya', 'kosong') THEN
    RAISE EXCEPTION 'Invalid demo preset: %', COALESCE(p_preset, '<NULL>') USING ERRCODE = '22023';
  END IF;
  IF NOT alora_demo.is_valid_alora_dataset(p_dataset) THEN
    RAISE EXCEPTION 'Invalid AloraDataset payload' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_row FROM alora_demo.shared_ledger WHERE ledger_id = 'primary' FOR UPDATE;
  v_next_version := COALESCE(v_row.version, 0) + 1;
  v_next_epoch := COALESCE(v_row.reset_epoch, 0) + 1;
  v_preset := CASE WHEN p_preset = 'kosong' THEN NULL ELSE p_preset END;
  INSERT INTO alora_demo.shared_ledger (
    ledger_id, dataset_json, preset, version, reset_epoch,
    updated_by_name, updated_by_role, last_action_label, updated_at
  )
  VALUES (
    'primary', p_dataset, v_preset, v_next_version, v_next_epoch,
    v_actor_name, 'owner', 'RESET_' || upper(p_preset), NOW()
  )
  ON CONFLICT (ledger_id) DO UPDATE
  SET dataset_json = EXCLUDED.dataset_json, preset = EXCLUDED.preset,
      version = alora_demo.shared_ledger.version + 1,
      reset_epoch = alora_demo.shared_ledger.reset_epoch + 1,
      updated_by_name = EXCLUDED.updated_by_name, updated_by_role = EXCLUDED.updated_by_role,
      last_action_label = EXCLUDED.last_action_label, updated_at = NOW()
  RETURNING * INTO v_row;
  RETURN jsonb_build_object(
    'ok', TRUE, 'code', 'RESET_OK', 'version', v_row.version,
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
  v_new_id UUID;
BEGIN
  PERFORM alora_demo.assert_go_live_rpc_access(TRUE);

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
REVOKE ALL ON FUNCTION alora_demo.is_valid_alora_dataset(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.assert_go_live_rpc_access(BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.set_go_live_security_mode(BOOLEAN, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.get_security_gate_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_security_gate_status() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.get_demo_shared_ledger() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_demo_shared_ledger() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.get_demo_shared_ledger_meta() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_demo_shared_ledger_meta() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.init_demo_shared_ledger_if_empty(JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.init_demo_shared_ledger_if_empty(JSONB, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.save_demo_shared_ledger(BIGINT, BIGINT, JSONB, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_demo_shared_ledger(BIGINT, BIGINT, JSONB, TEXT, TEXT, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.reset_demo_shared_ledger(TEXT, TEXT, JSONB, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_demo_shared_ledger(TEXT, TEXT, JSONB, TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
