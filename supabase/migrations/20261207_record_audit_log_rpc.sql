-- ============================================================================
-- ALORA GARMENT SIM — RPC: public.record_audit_log
-- SECURITY DEFINER audit writer allowing anon & authenticated callers to insert
-- validated audit rows without granting direct table privileges or anon RLS.
-- ============================================================================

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
SET search_path = public, pg_temp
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
  IF v_actor_name = '' THEN
    RAISE EXCEPTION 'actor_name must not be empty' USING ERRCODE = '22023';
  END IF;

  IF v_actor_role NOT IN (
    'owner',
    'admin_finance',
    'koordinator_produksi',
    'admin_gudang',
    'admin_produksi',
    'admin_inventory'
  ) THEN
    RAISE EXCEPTION 'Invalid actor_role: %', COALESCE(actor_role, '<NULL>')
      USING ERRCODE = '22023';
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
    actor_name,
    actor_role,
    action_code,
    entity_type,
    entity_id,
    summary
  )
  VALUES (
    v_actor_name,
    v_actor_role,
    v_action_code,
    v_entity_type,
    v_entity_id,
    v_summary
  )
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_audit_log(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
