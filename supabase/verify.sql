-- ============================================================================
-- ALORA GARMENT SIM — READ-ONLY SCHEMA & SECURITY VERIFICATION QUERY (R4)
-- Single SELECT statement; zero DDL, zero writes, safe for production SQL editor.
-- ============================================================================

WITH public_tables AS (
  SELECT c.oid, c.relname, c.relrowsecurity
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
),
rls_summary AS (
  SELECT
    COUNT(*)::INT AS total_tables,
    COUNT(*) FILTER (WHERE relrowsecurity)::INT AS rls_enabled
  FROM public_tables
),
policy_summary AS (
  SELECT
    COUNT(*)::INT AS total_policies,
    COUNT(*) FILTER (
      WHERE permissive = 'PERMISSIVE'
        AND cmd = 'ALL'
        AND (
          lower(regexp_replace(COALESCE(qual, ''), '[\s()]', '', 'g')) = 'true'
          OR lower(regexp_replace(COALESCE(with_check, ''), '[\s()]', '', 'g')) = 'true'
        )
    )::INT AS permissive_all_true,
    COUNT(*) FILTER (
      WHERE 'anon' = ANY(roles) OR 'public' = ANY(roles)
    )::INT AS anon_policies
  FROM pg_catalog.pg_policies
  WHERE schemaname = 'public'
),
required_column_pairs(col_key, tbl_name, col_name) AS (
  VALUES
    ('paused_at', 'production_spk', 'paused_at'),
    ('pause_reason', 'production_spk', 'pause_reason'),
    ('cancelled_at', 'production_spk', 'cancelled_at'),
    ('cancel_reason', 'production_spk', 'cancel_reason'),
    ('roll_history', 'fabric_rolls', 'roll_history'),
    ('ever_issued_spk_ids', 'fabric_rolls', 'ever_issued_spk_ids'),
    ('previous_spk_id_before_return', 'fabric_rolls', 'previous_spk_id_before_return'),
    ('return_to_rack_reason', 'fabric_rolls', 'return_to_rack_reason'),
    ('last_receiving_location', 'fabric_rolls', 'last_receiving_location'),
    ('price_correction_note', 'fabric_rolls', 'price_correction_note'),
    ('grade_b_reason', 'qc_inspections', 'grade_b_reason'),
    ('grade_b_reason', 'piece_rate_ledger', 'grade_b_reason'),
    ('grade_b_reason_breakdown', 'qc_inspections', 'grade_b_reason_breakdown'),
    ('grade_b_reason_note', 'qc_inspections', 'grade_b_reason_note'),
    ('grade_b_reason_note', 'piece_rate_ledger', 'grade_b_reason_note'),
    ('reject_tailor_pcs', 'qc_inspections', 'reject_tailor_pcs'),
    ('reject_reason_note', 'qc_inspections', 'reject_reason_note'),
    ('reject_compensated_ledger_row_id', 'qc_inspections', 'reject_compensated_ledger_row_id'),
    ('needs_tailor_fault_adjustment', 'piece_rate_ledger', 'needs_tailor_fault_adjustment'),
    ('grade_b_tailor_fault_reduction_pct', 'company_settings', 'grade_b_tailor_fault_reduction_pct'),
    ('grade_b_non_fault_reduction_pct', 'company_settings', 'grade_b_non_fault_reduction_pct'),
    ('grade_b_button_reduction_pct', 'company_settings', 'grade_b_button_reduction_pct'),
    ('is_active', 'fabric_types', 'is_active')
),
key_column_rollup AS (
  SELECT
    r.col_key,
    BOOL_AND(c.column_name IS NOT NULL) AS all_present
  FROM required_column_pairs r
  LEFT JOIN information_schema.columns c
    ON c.table_schema = 'public'
   AND c.table_name = r.tbl_name
   AND c.column_name = r.col_name
  GROUP BY r.col_key
),
key_columns_summary AS (
  SELECT
    COUNT(*) FILTER (WHERE all_present)::INT AS present_count,
    COUNT(*)::INT AS expected_count
  FROM key_column_rollup
),
check_constraints AS (
  SELECT
    t.relname AS table_name,
    con.conname AS constraint_name,
    pg_catalog.pg_get_constraintdef(con.oid) AS def
  FROM pg_catalog.pg_constraint con
  JOIN public_tables t ON t.oid = con.conrelid
  WHERE con.contype = 'c'
),
fabric_roll_status_check AS (
  SELECT EXISTS (
    SELECT 1
    FROM check_constraints
    WHERE table_name = 'fabric_rolls'
      AND def LIKE '%status%'
      AND def LIKE '%''pending_scan_in''%'
      AND def LIKE '%''in_stock''%'
      AND def LIKE '%''issued_to_cutting''%'
      AND def LIKE '%''consumed_in_spk''%'
      AND def LIKE '%''menunggu_kembali_rak''%'
      AND def LIKE '%''ditahan_meja_gelar''%'
      AND def LIKE '%''karantina_retur''%'
      AND def LIKE '%''dikirim_ke_supplier''%'
      AND def LIKE '%''selesai_retur''%'
  ) AS ok
),
spk_status_check AS (
  SELECT EXISTS (
    SELECT 1
    FROM check_constraints
    WHERE table_name = 'production_spk'
      AND def LIKE '%status%'
      AND def LIKE '%''planned''%'
      AND def LIKE '%''cutting''%'
      AND def LIKE '%''in_progress''%'
      AND def LIKE '%''ditunda_kain_cacat''%'
      AND def LIKE '%''partial_warehouse''%'
      AND def LIKE '%''completed''%'
      AND def LIKE '%''cancelled''%'
  ) AS ok
),
grade_b_reason_check AS (
  SELECT
    EXISTS (
      SELECT 1
      FROM check_constraints
      WHERE table_name = 'qc_inspections'
        AND def LIKE '%grade_b_reason%'
        AND def NOT LIKE '%grade_b_reason_breakdown%'
        AND def LIKE '%''habis_bahan''%'
        AND def LIKE '%''kesalahan_penjahit''%'
        AND def LIKE '%''cacat_kain_supplier''%'
        AND def LIKE '%''rework''%'
    ) AS qc_ok,
    EXISTS (
      SELECT 1
      FROM check_constraints
      WHERE table_name = 'piece_rate_ledger'
        AND def LIKE '%grade_b_reason%'
        AND def LIKE '%''habis_bahan''%'
        AND def LIKE '%''kesalahan_penjahit''%'
        AND def LIKE '%''cacat_kain_supplier''%'
        AND def LIKE '%''rework''%'
    ) AS ledger_ok
),
grade_b_breakdown_check AS (
  SELECT EXISTS (
    SELECT 1
    FROM check_constraints
    WHERE table_name = 'qc_inspections'
      AND constraint_name = 'chk_qc_grade_b_reason_breakdown'
      AND def LIKE '%''habis_bahan''%'
      AND def LIKE '%''kesalahan_penjahit''%'
      AND def LIKE '%''cacat_kain_supplier''%'
      AND def LIKE '%''rework''%'
  ) AS ok
),
sj_retur_check AS (
  SELECT
    EXISTS (
      SELECT 1
      FROM check_constraints
      WHERE table_name = 'surat_jalan_retur'
        AND def LIKE '%settlement_type%'
        AND def LIKE '%''pending''%'
        AND def LIKE '%''no_settlement''%'
        AND def LIKE '%''replacement_roll''%'
        AND def LIKE '%''credit_note''%'
        AND def LIKE '%''refund''%'
    ) AS settlement_ok,
    EXISTS (
      SELECT 1
      FROM check_constraints
      WHERE table_name = 'surat_jalan_retur'
        AND constraint_name = 'chk_sj_retur_no_settlement_zero'
    ) AS zero_chk_ok
),
rpc_meta AS (
  SELECT
    p.oid,
    p.prosecdef,
    pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_exec,
    pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_can_exec,
    NOT pg_catalog.has_function_privilege('public', p.oid, 'EXECUTE') AS public_revoked
  FROM pg_catalog.pg_proc p
  JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'record_audit_log'
    AND pg_catalog.pg_get_function_identity_arguments(p.oid) =
      'actor_name text, actor_role text, action_code text, entity_type text, entity_id text, summary text'
),
anon_table_privs AS (
  SELECT COUNT(*)::INT AS priv_count
  FROM public_tables t
  CROSS JOIN (
    VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')
  ) AS priv(name)
  WHERE pg_catalog.has_table_privilege('anon', t.oid, priv.name)
),
rpc_security_summary AS (
  SELECT
    EXISTS (SELECT 1 FROM rpc_meta) AS fn_exists,
    COALESCE((SELECT prosecdef FROM rpc_meta LIMIT 1), FALSE) AS is_secdef,
    COALESCE((SELECT anon_can_exec FROM rpc_meta LIMIT 1), FALSE) AS anon_can_exec,
    COALESCE((SELECT auth_can_exec FROM rpc_meta LIMIT 1), FALSE) AS auth_can_exec,
    COALESCE((SELECT public_revoked FROM rpc_meta LIMIT 1), FALSE) AS public_revoked,
    (SELECT priv_count FROM anon_table_privs) AS anon_tbl_privs,
    (SELECT anon_policies FROM policy_summary) AS anon_policies
),
all_checks AS (
  SELECT
    1 AS check_order,
    'public_tables_count' AS check_key,
    '28' AS expected,
    total_tables::TEXT AS actual,
    (total_tables = 28) AS passed
  FROM rls_summary

  UNION ALL
  SELECT
    2,
    'rls_enabled_tables',
    '28/28',
    rls_enabled::TEXT || '/' || total_tables::TEXT,
    (rls_enabled = 28 AND total_tables = 28)
  FROM rls_summary

  UNION ALL
  SELECT
    3,
    'total_policies_count',
    '78',
    total_policies::TEXT,
    (total_policies = 78)
  FROM policy_summary

  UNION ALL
  SELECT
    4,
    'permissive_all_true_policies',
    '0',
    permissive_all_true::TEXT,
    (permissive_all_true = 0)
  FROM policy_summary

  UNION ALL
  SELECT
    5,
    'key_columns_present',
    '21/21',
    present_count::TEXT || '/' || expected_count::TEXT,
    (present_count = 21 AND expected_count = 21)
  FROM key_columns_summary

  UNION ALL
  SELECT
    6,
    'qc_in_process_logs_exists',
    'true',
    CASE WHEN EXISTS (SELECT 1 FROM public_tables WHERE relname = 'qc_in_process_logs') THEN 'true' ELSE 'false' END,
    EXISTS (SELECT 1 FROM public_tables WHERE relname = 'qc_in_process_logs')

  UNION ALL
  SELECT
    7,
    'audit_logs_row_count',
    'integer >= 0',
    (SELECT COUNT(*)::TEXT FROM public.audit_logs),
    TRUE

  UNION ALL
  SELECT
    8,
    'chk_fabric_rolls_status_9',
    '9 statuses incl. menunggu_kembali_rak & ditahan_meja_gelar',
    CASE WHEN ok THEN '9/9 valid' ELSE 'missing status check' END,
    ok
  FROM fabric_roll_status_check

  UNION ALL
  SELECT
    9,
    'chk_production_spk_status_7',
    '7 statuses incl. ditunda_kain_cacat',
    CASE WHEN ok THEN '7/7 valid' ELSE 'missing status check' END,
    ok
  FROM spk_status_check

  UNION ALL
  SELECT
    10,
    'chk_grade_b_reason_4',
    '4 reasons on qc_inspections & piece_rate_ledger',
    'qc=' || qc_ok::TEXT || ', ledger=' || ledger_ok::TEXT,
    (qc_ok AND ledger_ok)
  FROM grade_b_reason_check

  UNION ALL
  SELECT
    11,
    'chk_grade_b_reason_breakdown_jsonb_4',
    'chk_qc_grade_b_reason_breakdown with 4 JSONB keys',
    CASE WHEN ok THEN '4/4 keys valid' ELSE 'missing/mismatched check' END,
    ok
  FROM grade_b_breakdown_check

  UNION ALL
  SELECT
    12,
    'chk_sj_retur_settlement_and_zero',
    'no_settlement + chk_sj_retur_no_settlement_zero',
    'settlement=' || settlement_ok::TEXT || ', zero_chk=' || zero_chk_ok::TEXT,
    (settlement_ok AND zero_chk_ok)
  FROM sj_retur_check

  UNION ALL
  SELECT
    13,
    'rpc_record_audit_log_security',
    'secdef=true, anon_exec=true, auth_exec=true, public_revoked=true, anon_tbl_privs=0, anon_policies=0',
    'secdef=' || is_secdef::TEXT
      || ', anon_exec=' || anon_can_exec::TEXT
      || ', auth_exec=' || auth_can_exec::TEXT
      || ', public_revoked=' || public_revoked::TEXT
      || ', anon_tbl_privs=' || anon_tbl_privs::TEXT
      || ', anon_policies=' || anon_policies::TEXT,
    (fn_exists AND is_secdef AND anon_can_exec AND auth_can_exec AND public_revoked AND anon_tbl_privs = 0 AND anon_policies = 0)
  FROM rpc_security_summary
)
SELECT check_order, check_key, expected, actual, passed
FROM all_checks
ORDER BY check_order;
