-- ============================================================================
-- ALORA GARMENT SIM — READ-ONLY DEMO SHARED LEDGER VERIFICATION QUERY
-- Single SELECT statement, zero DDL/DML, safe for production SQL editor.
-- ============================================================================

WITH public_tables AS (
  SELECT COUNT(*)::INT AS total_tables
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
),
demo_schema AS (
  SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = 'alora_demo'
),
demo_rls_summary AS (
  SELECT
    COUNT(*)::INT AS total_tables,
    COUNT(*) FILTER (WHERE c.relrowsecurity)::INT AS rls_enabled
  FROM pg_catalog.pg_class c
  JOIN demo_schema s ON s.oid = c.relnamespace
  WHERE c.relkind = 'r' AND c.relname IN ('shared_ledger', 'reset_guard')
),
anon_demo_privs AS (
  SELECT
    EXISTS (SELECT 1 FROM demo_schema) AS schema_exists,
    COALESCE((SELECT pg_catalog.has_schema_privilege('anon', s.oid, 'USAGE') FROM demo_schema s), FALSE) AS schema_usage,
    (
      SELECT COUNT(*)::INT
      FROM pg_catalog.pg_class c
      JOIN demo_schema s ON s.oid = c.relnamespace
      CROSS JOIN (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) AS priv(name)
      WHERE c.relkind = 'r' AND pg_catalog.has_table_privilege('anon', c.oid, priv.name)
    ) AS tbl_privs,
    (SELECT COUNT(*)::INT FROM pg_catalog.pg_policies WHERE schemaname = 'alora_demo') AS policies
),
reset_guard_seed AS (
  SELECT COUNT(*)::INT AS seeded_rows
  FROM alora_demo.reset_guard
  WHERE guard_id = 'primary' AND length(btrim(COALESCE(reset_key_hash, ''))) > 0
),
expected_rpcs(fn_name, identity_args) AS (
  VALUES
    ('get_demo_shared_ledger', ''),
    ('get_demo_shared_ledger_meta', ''),
    ('init_demo_shared_ledger_if_empty', 'p_dataset jsonb, p_preset text'),
    ('save_demo_shared_ledger', 'p_expected_version bigint, p_expected_reset_epoch bigint, p_dataset jsonb, p_actor_name text, p_actor_role text, p_action_label text'),
    ('reset_demo_shared_ledger', 'p_reset_key text, p_preset text, p_dataset jsonb, p_actor_name text')
),
demo_rpcs_summary AS (
  SELECT
    COUNT(*) FILTER (
      WHERE p.oid IS NOT NULL AND p.prosecdef
        AND NOT pg_catalog.has_function_privilege('public', p.oid, 'EXECUTE')
        AND pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        AND pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )::INT AS valid_count,
    COUNT(*)::INT AS expected_count
  FROM expected_rpcs e
  LEFT JOIN pg_catalog.pg_proc p
    ON p.proname = e.fn_name
   AND p.pronamespace = (SELECT oid FROM pg_catalog.pg_namespace WHERE nspname = 'public')
   AND pg_catalog.pg_get_function_identity_arguments(p.oid) = e.identity_args
),
expected_helpers(fn_name, identity_args) AS (
  VALUES
    ('verify_reset_key', 'p_candidate text'),
    ('rotate_reset_key', 'p_new_key text'),
    ('is_valid_alora_dataset', 'p_dataset jsonb')
),
private_helpers_summary AS (
  SELECT
    COUNT(*) FILTER (
      WHERE p.oid IS NOT NULL
        AND NOT pg_catalog.has_function_privilege('public', p.oid, 'EXECUTE')
        AND NOT pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
        AND NOT pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    )::INT AS revoked_count,
    COUNT(*)::INT AS expected_count
  FROM expected_helpers e
  LEFT JOIN pg_catalog.pg_proc p
    ON p.proname = e.fn_name
   AND p.pronamespace = (SELECT oid FROM demo_schema)
   AND pg_catalog.pg_get_function_identity_arguments(p.oid) = e.identity_args
),
all_checks AS (
  SELECT 1 AS check_order, 'public_tables_still_28' AS check_key, '28' AS expected,
    total_tables::TEXT AS actual, (total_tables = 28) AS passed
  FROM public_tables
  UNION ALL
  SELECT 2, 'alora_demo_tables_rls_2_of_2', '2/2',
    rls_enabled::TEXT || '/' || total_tables::TEXT, (total_tables = 2 AND rls_enabled = 2)
  FROM demo_rls_summary
  UNION ALL
  SELECT 3, 'anon_zero_alora_demo_privs', 'schema_usage=false, tbl_privs=0, policies=0',
    'schema_usage=' || schema_usage::TEXT || ', tbl_privs=' || tbl_privs::TEXT || ', policies=' || policies::TEXT,
    (schema_exists AND NOT schema_usage AND tbl_privs = 0 AND policies = 0)
  FROM anon_demo_privs
  UNION ALL
  SELECT 4, 'reset_guard_seeded', '1', seeded_rows::TEXT, (seeded_rows = 1)
  FROM reset_guard_seed
  UNION ALL
  SELECT 5, 'demo_rpcs_security_5_of_5', '5/5',
    valid_count::TEXT || '/' || expected_count::TEXT, (valid_count = 5 AND expected_count = 5)
  FROM demo_rpcs_summary
  UNION ALL
  SELECT 6, 'private_helpers_revoked', '3/3',
    revoked_count::TEXT || '/' || expected_count::TEXT, (revoked_count = 3 AND expected_count = 3)
  FROM private_helpers_summary
)
SELECT check_order, check_key, expected, actual, passed
FROM all_checks
ORDER BY check_order;
