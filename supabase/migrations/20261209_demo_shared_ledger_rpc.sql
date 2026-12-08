-- ============================================================================
-- ALORA GARMENT SIM — SHARED DEMO LEDGER SCHEMA, GUARD & SECURITY DEFINER RPCS
-- Isolated in private schema `alora_demo`; 28 public tables & 78 policies untouched.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE SCHEMA IF NOT EXISTS alora_demo;
REVOKE ALL ON SCHEMA alora_demo FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS alora_demo.shared_ledger (
  ledger_id TEXT PRIMARY KEY DEFAULT 'primary' CHECK (ledger_id = 'primary'),
  dataset_json JSONB NOT NULL,
  preset TEXT NULL CHECK (preset IS NULL OR preset IN ('ringkas', 'kaya')),
  version BIGINT NOT NULL DEFAULT 1 CHECK (version >= 1),
  reset_epoch BIGINT NOT NULL DEFAULT 1 CHECK (reset_epoch >= 1),
  updated_by_name TEXT NOT NULL DEFAULT 'System Seed',
  updated_by_role TEXT NOT NULL DEFAULT 'owner',
  last_action_label TEXT NOT NULL DEFAULT 'INIT',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alora_demo.reset_guard (
  guard_id TEXT PRIMARY KEY DEFAULT 'primary' CHECK (guard_id = 'primary'),
  reset_key_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE alora_demo.shared_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE alora_demo.reset_guard ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA alora_demo FROM PUBLIC, anon, authenticated;

INSERT INTO alora_demo.reset_guard (guard_id, reset_key_hash, updated_at)
VALUES (
  'primary',
  'sha256$b9a9586a8e92d4550c2c5b353ad68d62$d93865149e032b5b344f0b75f4038360659ee9f3bed2c2177e7f59fb3d036db4',
  NOW()
)
ON CONFLICT (guard_id) DO UPDATE
SET reset_key_hash = EXCLUDED.reset_key_hash, updated_at = NOW();

-- Private helpers in `alora_demo` (revoked from PUBLIC, anon, authenticated)
CREATE OR REPLACE FUNCTION alora_demo.is_valid_alora_dataset(p_dataset JSONB)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT p_dataset IS NOT NULL AND jsonb_typeof(p_dataset) = 'object' AND (p_dataset ?& ARRAY[
    'users', 'companySettings', 'models', 'workers', 'fabricTypes', 'fabricMotifs',
    'fabricRolls', 'suratJalanReturs', 'spks', 'spkMotifs', 'remnantPermakStocks',
    'remnantPermakTxs', 'wasteLogs', 'sewingAssignments', 'buttoningAssignments',
    'qcInProcessLogs', 'qcInspections', 'steamEntries', 'fgBatches', 'fgUnits',
    'outboundLogs', 'customerReturns', 'inventoryItems', 'inventoryTransactions',
    'pieceRateLedger', 'payrollRuns', 'auditLogs'
  ]);
$$;

CREATE OR REPLACE FUNCTION alora_demo.verify_reset_key(p_candidate TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_hash TEXT;
  v_salt TEXT;
BEGIN
  SELECT reset_key_hash INTO v_hash FROM alora_demo.reset_guard WHERE guard_id = 'primary';
  IF v_hash IS NULL OR v_hash = '' THEN RETURN FALSE; END IF;
  IF v_hash LIKE 'sha256$%' THEN
    v_salt := split_part(v_hash, '$', 2);
    IF v_salt = '' THEN RETURN FALSE; END IF;
    RETURN COALESCE(
      ('sha256$' || v_salt || '$' || encode(
        digest('alora_demo_reset_v1:' || v_salt || ':' || COALESCE(p_candidate, ''), 'sha256'),
        'hex'
      )) = v_hash,
      FALSE
    );
  ELSIF v_hash LIKE '$2%' THEN
    RETURN COALESCE(crypt(COALESCE(p_candidate, ''), v_hash) = v_hash, FALSE);
  END IF;
  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION alora_demo.rotate_reset_key(p_new_key TEXT)
RETURNS VOID LANGUAGE plpgsql
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_trimmed TEXT := btrim(COALESCE(p_new_key, ''));
BEGIN
  IF length(v_trimmed) < 8 THEN
    RAISE EXCEPTION 'Reset key must be at least 8 characters' USING ERRCODE = '22023';
  END IF;
  INSERT INTO alora_demo.reset_guard (guard_id, reset_key_hash, updated_at)
  VALUES ('primary', crypt(v_trimmed, gen_salt('bf', 10)), NOW())
  ON CONFLICT (guard_id) DO UPDATE
  SET reset_key_hash = EXCLUDED.reset_key_hash, updated_at = NOW();
END;
$$;

REVOKE ALL ON FUNCTION alora_demo.is_valid_alora_dataset(JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.verify_reset_key(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION alora_demo.rotate_reset_key(TEXT) FROM PUBLIC, anon, authenticated;

-- Public SECURITY DEFINER RPCs (PUBLIC revoked; anon & authenticated EXECUTE)
CREATE OR REPLACE FUNCTION public.get_demo_shared_ledger()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions, alora_demo, pg_temp AS $$
DECLARE
  v_row alora_demo.shared_ledger%ROWTYPE;
BEGIN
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
  v_preset TEXT;
BEGIN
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
  v_row alora_demo.shared_ledger%ROWTYPE;
  v_next_version BIGINT;
  v_next_epoch BIGINT;
  v_preset TEXT;
  v_actor_name TEXT := COALESCE(NULLIF(btrim(p_actor_name), ''), 'Pengelola Demo');
BEGIN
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
