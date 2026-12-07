-- ============================================================================
-- ALORA GARMENT SIM — HARDEN ANON TABLE PRIVILEGES & DEFAULT ACL (SCHEMA PUBLIC)
-- Live R1 pg_default_acl audit confirmed all 28 public tables are owned by
-- role `postgres` (with default ACL `anon=Dxtm/postgres`: TRUNCATE, REFERENCES,
-- TRIGGER, and PG17+ MAINTAIN; 0 DML). Strip non-DML table privileges for
-- `anon` in `public` and update default privileges so future `public` tables
-- never re-grant them to `anon`. Zero changes to `authenticated`,
-- `service_role`, DML grants, RLS policies, or `storage`/`realtime`/`auth`.
-- ============================================================================
REVOKE REFERENCES, TRIGGER, TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;

DO $$
DECLARE
  v_pg_version_num INT := current_setting('server_version_num')::INT;
  v_priv_list TEXT := CASE
    WHEN v_pg_version_num >= 170000 THEN 'REFERENCES, TRIGGER, TRUNCATE, MAINTAIN'
    ELSE 'REFERENCES, TRIGGER, TRUNCATE'
  END;
  v_target_role TEXT;
BEGIN
  IF v_pg_version_num >= 170000 THEN
    EXECUTE 'REVOKE MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon';
  END IF;

  -- Always harden default privileges for the active table-creating role in schema public
  EXECUTE format(
    'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE %s ON TABLES FROM anon',
    v_priv_list
  );

  -- Explicitly target `postgres` (live owner of 28/28 public tables) and
  -- `supabase_admin` when the executing role holds membership in them
  FOREACH v_target_role IN ARRAY ARRAY['postgres', 'supabase_admin']
  LOOP
    IF v_target_role <> current_user
       AND EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = v_target_role)
       AND pg_catalog.pg_has_role(current_user, v_target_role, 'MEMBER')
    THEN
      EXECUTE format(
        'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public REVOKE %s ON TABLES FROM anon',
        v_target_role,
        v_priv_list
      );
    END IF;
  END LOOP;
END;
$$;
