-- ============================================================================
-- ALORA GARMENT SIM — COMPLETE POSTGRESQL SCHEMA & RLS POLICIES
-- Zero-Drift Multi-Motif Production, Dual-Mode FG, & Toggleable Piece-Rate Payroll
-- Default Timezone Assumption: Asia/Jakarta (UTC+7)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES & RBAC (6 ROLES + EXTRA CAPABILITIES)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  -- Hybrid account identifier: short username mapped to synthetic <username>@internal.aloragarment.id for future Supabase Auth cutover
  username TEXT UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (
    role IN (
      'owner',
      'admin_finance',
      'koordinator_produksi',
      'admin_gudang',
      'admin_produksi',
      'admin_inventory'
    )
  ),
  extra_capabilities TEXT[] NOT NULL DEFAULT '{}',
  default_warehouse_id TEXT,
  assigned_warehouse_ids TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

-- ----------------------------------------------------------------------------
-- 2. COMPANY SETTINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.company_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name TEXT NOT NULL DEFAULT 'Alora Garment',
  address TEXT NOT NULL DEFAULT 'Tasikmalaya, Jawa Barat',
  phone TEXT NOT NULL DEFAULT '0812-2345-6789',
  enable_payroll_module BOOLEAN NOT NULL DEFAULT TRUE,
  grade_b_tailor_fault_reduction_pct NUMERIC(5,2) DEFAULT 20 CHECK (grade_b_tailor_fault_reduction_pct >= 0 AND grade_b_tailor_fault_reduction_pct <= 100),
  grade_b_non_fault_reduction_pct NUMERIC(5,2) DEFAULT 0 CHECK (grade_b_non_fault_reduction_pct >= 0 AND grade_b_non_fault_reduction_pct <= 100),
  grade_b_button_reduction_pct NUMERIC(5,2) DEFAULT 10 CHECK (grade_b_button_reduction_pct >= 0 AND grade_b_button_reduction_pct <= 100),
  updated_by UUID REFERENCES public.profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 3. MASTER MODELS & WORKERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_code TEXT NOT NULL UNIQUE,
  model_name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Setelan & Gamis',
  sample_photo_url TEXT,
  closure_type TEXT NOT NULL DEFAULT 'button' CHECK (closure_type IN ('button', 'zipper', 'none')),
  titik_kancing INTEGER NOT NULL DEFAULT 0 CHECK (titik_kancing >= 0),
  sewing_rate_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (sewing_rate_rp >= 0),
  cmt_rate_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cmt_rate_rp >= 0),
  lubang_rate_per_titik_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (lubang_rate_per_titik_rp >= 0),
  pasang_rate_per_titik_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (pasang_rate_per_titik_rp >= 0),
  selling_price_estimate_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (selling_price_estimate_rp >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.workers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  worker_type TEXT NOT NULL CHECK (
    worker_type IN ('penjahit_internal', 'cmt_maklon', 'operator_kancing')
  ),
  mandor_group TEXT,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. RAW FABRIC: TYPES, MOTIFS, ROLLS & SUPPLIER RETURNS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fabric_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.fabric_motifs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fabric_type_id UUID NOT NULL REFERENCES public.fabric_types(id) ON DELETE RESTRICT,
  motif_code TEXT NOT NULL UNIQUE,
  motif_name TEXT NOT NULL,
  color_variant TEXT,
  photo_url TEXT,
  min_stock_yards NUMERIC(12,2) NOT NULL DEFAULT 100 CHECK (min_stock_yards >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.surat_jalan_retur (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sj_number TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'karantina_retur' CHECK (
    status IN ('karantina_retur', 'dikirim_ke_supplier', 'selesai_retur')
  ),
  settlement_type TEXT CHECK (
    settlement_type IN ('pending', 'no_settlement', 'replacement_roll', 'credit_note', 'refund')
  ) DEFAULT 'pending',
  settlement_amount_rp NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (settlement_amount_rp >= 0),
  notes TEXT,
  shipped_at TIMESTAMPTZ,
  shipped_by TEXT,
  settled_at TIMESTAMPTZ,
  settled_by TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sj_retur_no_settlement_zero CHECK (
    settlement_type IS DISTINCT FROM 'no_settlement' OR settlement_amount_rp = 0
  )
);

CREATE TABLE IF NOT EXISTS public.fabric_rolls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_code TEXT NOT NULL UNIQUE CHECK (char_length(qr_code) <= 18 AND qr_code = upper(qr_code)),
  motif_id UUID NOT NULL REFERENCES public.fabric_motifs(id) ON DELETE RESTRICT,
  roll_number INTEGER NOT NULL CHECK (roll_number >= 1),
  supplier_name TEXT NOT NULL,
  rack_location TEXT NOT NULL DEFAULT 'RAK-A1',
  yard_initial NUMERIC(10,2) NOT NULL CHECK (yard_initial > 0),
  yard_used_in_spk NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (yard_used_in_spk >= 0),
  yard_returned NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (yard_returned >= 0),
  price_per_yard_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (price_per_yard_rp >= 0),
  price_status TEXT NOT NULL DEFAULT 'confirmed' CHECK (price_status IN ('confirmed', 'pending_finance')),
  price_correction_note TEXT,
  status TEXT NOT NULL DEFAULT 'pending_scan_in' CHECK (
    status IN (
      'pending_scan_in',
      'in_stock',
      'issued_to_cutting',
      'consumed_in_spk',
      'menunggu_kembali_rak',
      'ditahan_meja_gelar',
      'menunggu_terima_retur',
      'karantina_retur',
      'dikirim_ke_supplier',
      'selesai_retur',
      'in_transit_warehouse'
    )
  ),
  spk_id UUID,
  previous_spk_id_before_return UUID,
  ever_issued_spk_ids TEXT[] NOT NULL DEFAULT '{}',
  roll_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  return_to_rack_reason TEXT,
  last_receiving_location TEXT,
  defect_reason TEXT,
  sj_retur_id UUID REFERENCES public.surat_jalan_retur(id) ON DELETE SET NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned_in_at TIMESTAMPTZ,
  issued_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  CONSTRAINT uq_motif_roll_seq UNIQUE (motif_id, roll_number),
  CONSTRAINT chk_roll_yard_balance CHECK (yard_used_in_spk + yard_returned <= yard_initial)
);

-- ----------------------------------------------------------------------------
-- 5. MULTI-MOTIF SPK, CUTTING, REMNANT PERMAK & WASTE MAJUN
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.production_spk (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_code TEXT NOT NULL UNIQUE,
  model_id UUID NOT NULL REFERENCES public.master_models(id) ON DELETE RESTRICT,
  titik_kancing INTEGER NOT NULL DEFAULT 0 CHECK (titik_kancing >= 0),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (
    status IN ('planned', 'cutting', 'in_progress', 'ditunda_kain_cacat', 'partial_warehouse', 'completed', 'cancelled')
  ),
  notes TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  paused_at TIMESTAMPTZ,
  pause_reason TEXT,
  cancelled_at TIMESTAMPTZ,
  cancel_reason TEXT
);

ALTER TABLE public.fabric_rolls
  ADD CONSTRAINT fk_fabric_rolls_spk
  FOREIGN KEY (spk_id) REFERENCES public.production_spk(id) ON DELETE SET NULL;

ALTER TABLE public.fabric_rolls
  ADD CONSTRAINT fk_fabric_rolls_previous_spk
  FOREIGN KEY (previous_spk_id_before_return) REFERENCES public.production_spk(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.spk_motifs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  motif_id UUID NOT NULL REFERENCES public.fabric_motifs(id) ON DELETE RESTRICT,
  target_rolls INTEGER NOT NULL DEFAULT 1 CHECK (target_rolls >= 1),
  size_cut_breakdown JSONB NOT NULL DEFAULT '{"ALL":0,"S":0,"M":0,"L":0,"XL":0}'::jsonb,
  total_cut_pcs INTEGER NOT NULL DEFAULT 0 CHECK (total_cut_pcs >= 0),
  cutting_completed_at TIMESTAMPTZ,
  UNIQUE (spk_id, motif_id)
);

CREATE TABLE IF NOT EXISTS public.spk_rolls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  roll_id UUID NOT NULL REFERENCES public.fabric_rolls(id) ON DELETE RESTRICT,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (spk_id, roll_id)
);

CREATE TABLE IF NOT EXISTS public.remnant_permak_stock (
  motif_id UUID PRIMARY KEY REFERENCES public.fabric_motifs(id) ON DELETE CASCADE,
  balance_meters NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (balance_meters >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.remnant_permak_tx (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  motif_id UUID NOT NULL REFERENCES public.fabric_motifs(id) ON DELETE RESTRICT,
  spk_id UUID REFERENCES public.production_spk(id) ON DELETE SET NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('in_from_cutting', 'used_in_qc_rework', 'adjustment')),
  meters NUMERIC(10,2) NOT NULL CHECK (meters > 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.waste_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID REFERENCES public.production_spk(id) ON DELETE SET NULL,
  weight_kg NUMERIC(10,2) NOT NULL CHECK (weight_kg > 0),
  status TEXT NOT NULL DEFAULT 'stored' CHECK (status IN ('stored', 'sold')),
  sold_date DATE,
  sold_amount_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (sold_amount_rp >= 0),
  buyer_notes TEXT,
  logged_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. SEWING, BUTTONING, IN-PROCESS QC, FINAL QC & STEAM
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sewing_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  assigned_pcs INTEGER NOT NULL CHECK (assigned_pcs > 0),
  returned_unsewn_pcs INTEGER NOT NULL DEFAULT 0 CHECK (returned_unsewn_pcs >= 0),
  transferred_from_id UUID REFERENCES public.sewing_assignments(id) ON DELETE SET NULL,
  notes TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_sewing_net_pcs CHECK (returned_unsewn_pcs <= assigned_pcs)
);

CREATE TABLE IF NOT EXISTS public.buttoning_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  sewing_assignment_id UUID REFERENCES public.sewing_assignments(id) ON DELETE SET NULL,
  mode TEXT NOT NULL DEFAULT 'combined' CHECK (mode IN ('combined', 'split')),
  lubang_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  pasang_worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  qty_pcs INTEGER NOT NULL CHECK (qty_pcs > 0),
  titik_kancing INTEGER NOT NULL CHECK (titik_kancing > 0),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.qc_in_process_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  sewing_assignment_id UUID REFERENCES public.sewing_assignments(id) ON DELETE SET NULL,
  worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
  sampled_pcs INTEGER NOT NULL CHECK (sampled_pcs >= 1),
  passed_pcs INTEGER NOT NULL DEFAULT 0 CHECK (passed_pcs >= 0),
  defect_pcs INTEGER NOT NULL DEFAULT 0 CHECK (defect_pcs >= 0),
  action_note TEXT NOT NULL,
  notes TEXT,
  logged_by_name TEXT NOT NULL,
  logged_by_role TEXT NOT NULL CHECK (
    logged_by_role IN (
      'owner',
      'admin_finance',
      'koordinator_produksi',
      'admin_gudang',
      'admin_produksi',
      'admin_inventory'
    )
  ),
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_qc_in_process_sample_balance CHECK (passed_pcs + defect_pcs <= sampled_pcs)
);

CREATE TABLE IF NOT EXISTS public.qc_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  sewing_assignment_id UUID NOT NULL REFERENCES public.sewing_assignments(id) ON DELETE RESTRICT,
  buttoning_assignment_id UUID REFERENCES public.buttoning_assignments(id) ON DELETE SET NULL,
  passed_grade_a_pcs INTEGER NOT NULL DEFAULT 0 CHECK (passed_grade_a_pcs >= 0),
  rework_seam_pcs INTEGER NOT NULL DEFAULT 0 CHECK (rework_seam_pcs >= 0),
  rework_panel_pcs INTEGER NOT NULL DEFAULT 0 CHECK (rework_panel_pcs >= 0),
  permak_meters_used NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (permak_meters_used >= 0),
  grade_b_kain_pcs INTEGER NOT NULL DEFAULT 0 CHECK (grade_b_kain_pcs >= 0),
  grade_b_jahit_pcs INTEGER NOT NULL DEFAULT 0 CHECK (grade_b_jahit_pcs >= 0),
  grade_b_reason TEXT CHECK (grade_b_reason IN ('habis_bahan', 'kesalahan_penjahit', 'cacat_kain_supplier', 'rework')),
  grade_b_reason_breakdown JSONB,
  grade_b_reason_note TEXT,
  reject_tailor_pcs INTEGER NOT NULL DEFAULT 0 CHECK (reject_tailor_pcs >= 0),
  reject_reason_note TEXT,
  reject_compensated_ledger_row_id UUID,
  idempotency_key TEXT UNIQUE,
  notes TEXT,
  inspected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_qc_grade_b_reason_breakdown CHECK (
    grade_b_reason_breakdown IS NULL
    OR (
      jsonb_typeof(grade_b_reason_breakdown) = 'object'
      AND (grade_b_reason_breakdown - 'habis_bahan' - 'kesalahan_penjahit' - 'cacat_kain_supplier' - 'rework') = '{}'::jsonb
    )
  )
);

CREATE TABLE IF NOT EXISTS public.steam_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE CASCADE,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE CASCADE,
  steamed_grade_a_pcs INTEGER NOT NULL CHECK (steamed_grade_a_pcs > 0),
  handed_to_fg BOOLEAN NOT NULL DEFAULT TRUE,
  steamed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. DUAL-MODE FINISHED GOODS, OUTBOUND & CUSTOMER RETURNS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.finished_goods_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_qr TEXT NOT NULL UNIQUE CHECK (char_length(batch_qr) <= 18 AND batch_qr = upper(batch_qr)),
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE RESTRICT,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE RESTRICT,
  grade TEXT NOT NULL CHECK (grade IN ('A', 'B')),
  tracking_mode TEXT NOT NULL CHECK (tracking_mode IN ('batch', 'per_pcs')),
  size_label TEXT NOT NULL DEFAULT 'MIX',
  rack_location TEXT NOT NULL DEFAULT 'FG-A1',
  initial_pcs INTEGER NOT NULL CHECK (initial_pcs > 0),
  in_stock_pcs INTEGER NOT NULL DEFAULT 0 CHECK (in_stock_pcs >= 0),
  shipped_pcs INTEGER NOT NULL DEFAULT 0 CHECK (shipped_pcs >= 0),
  status TEXT NOT NULL DEFAULT 'pending_scan_in' CHECK (
    status IN ('pending_scan_in', 'in_stock', 'depleted')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned_in_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.finished_goods_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_qr TEXT NOT NULL UNIQUE CHECK (char_length(unit_qr) <= 18 AND unit_qr = upper(unit_qr)),
  batch_id UUID NOT NULL REFERENCES public.finished_goods_batches(id) ON DELETE CASCADE,
  size_label TEXT NOT NULL DEFAULT 'ALL',
  status TEXT NOT NULL DEFAULT 'pending_scan_in' CHECK (
    status IN ('pending_scan_in', 'in_stock', 'shipped', 'return_pending_qc')
  ),
  scanned_in_at TIMESTAMPTZ,
  shipped_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.outbound_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES public.finished_goods_batches(id) ON DELETE RESTRICT,
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE RESTRICT,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE RESTRICT,
  grade TEXT NOT NULL CHECK (grade IN ('A', 'B')),
  qty_pcs INTEGER NOT NULL CHECK (qty_pcs > 0),
  destination TEXT NOT NULL,
  unit_qrs TEXT[] NOT NULL DEFAULT '{}',
  shipped_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.customer_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  outbound_id UUID REFERENCES public.outbound_logs(id) ON DELETE SET NULL,
  batch_id UUID NOT NULL REFERENCES public.finished_goods_batches(id) ON DELETE RESTRICT,
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE RESTRICT,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE RESTRICT,
  original_grade TEXT NOT NULL CHECK (original_grade IN ('A', 'B')),
  final_grade TEXT CHECK (final_grade IN ('A', 'B')),
  qty_pcs INTEGER NOT NULL CHECK (qty_pcs > 0),
  status TEXT NOT NULL DEFAULT 'pending_qc' CHECK (status IN ('pending_qc', 'restocked')),
  reason TEXT,
  returned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

-- ----------------------------------------------------------------------------
-- 8. ACCESSORIES & SPAREPARTS INVENTORY
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('aksesoris', 'sparepart', 'kemasan')),
  unit TEXT NOT NULL DEFAULT 'pcs',
  photo_url TEXT,
  current_stock NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  min_stock NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  unit_price_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_price_rp >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('in', 'out', 'return_from_spk', 'opname')),
  allocation_target TEXT NOT NULL DEFAULT 'umum' CHECK (allocation_target IN ('spk', 'umum')),
  spk_id UUID REFERENCES public.production_spk(id) ON DELETE SET NULL,
  qty NUMERIC(12,2) NOT NULL,
  unit_price_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_price_rp >= 0),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 9. MODULAR PHASE 2: PIECE-RATE PAYROLL LEDGER & RUNS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code TEXT NOT NULL UNIQUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_tailor_rp NUMERIC(16,2) NOT NULL DEFAULT 0,
  total_button_rp NUMERIC(16,2) NOT NULL DEFAULT 0,
  total_adjustment_rp NUMERIC(16,2) NOT NULL DEFAULT 0,
  grand_total_rp NUMERIC(16,2) NOT NULL DEFAULT 0,
  ledger_row_ids TEXT[] NOT NULL DEFAULT '{}',
  notes TEXT,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_by TEXT NOT NULL,
  CONSTRAINT chk_payroll_dates CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.piece_rate_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  qc_inspection_id UUID REFERENCES public.qc_inspections(id) ON DELETE RESTRICT,
  buttoning_assignment_id UUID REFERENCES public.buttoning_assignments(id) ON DELETE SET NULL,
  spk_id UUID NOT NULL REFERENCES public.production_spk(id) ON DELETE RESTRICT,
  spk_motif_id UUID NOT NULL REFERENCES public.spk_motifs(id) ON DELETE RESTRICT,
  model_id UUID NOT NULL REFERENCES public.master_models(id) ON DELETE RESTRICT,
  worker_id UUID NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  role_category TEXT NOT NULL CHECK (
    role_category IN ('sewing', 'button_lubang', 'button_pasang', 'button_combined')
  ),
  grade_attributed TEXT NOT NULL DEFAULT 'A' CHECK (grade_attributed IN ('A', 'B')),
  qty_pcs INTEGER NOT NULL CHECK (qty_pcs > 0),
  titik_kancing INTEGER NOT NULL DEFAULT 0 CHECK (titik_kancing >= 0),
  unit_rate_rp NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_rate_rp >= 0),
  is_manual_rate_override BOOLEAN NOT NULL DEFAULT FALSE,
  adjustment_rp NUMERIC(14,2) NOT NULL DEFAULT 0,
  adjustment_note TEXT,
  grade_b_reason TEXT CHECK (grade_b_reason IN ('habis_bahan', 'kesalahan_penjahit', 'cacat_kain_supplier', 'rework')),
  grade_b_reason_note TEXT,
  needs_tailor_fault_adjustment BOOLEAN,
  gross_pay_rp NUMERIC(16,2) NOT NULL DEFAULT 0 CHECK (gross_pay_rp >= 0),
  status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
  payroll_run_id UUID REFERENCES public.payroll_runs(id) ON DELETE SET NULL,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);

ALTER TABLE public.qc_inspections
  ADD CONSTRAINT fk_qc_inspections_reject_compensated_ledger
  FOREIGN KEY (reject_compensated_ledger_row_id) REFERENCES public.piece_rate_ledger(id) ON DELETE SET NULL;

-- Relational PayrollRun history lookup: read historical runs via piece_rate_ledger.payroll_run_id alongside payroll_runs.ledger_row_ids
CREATE INDEX IF NOT EXISTS idx_piece_rate_ledger_payroll_run_id ON public.piece_rate_ledger(payroll_run_id);

CREATE OR REPLACE FUNCTION public.prevent_paid_piece_rate_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status = 'paid' THEN
    RAISE EXCEPTION 'Cannot delete paid piece_rate_ledger row %', OLD.id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_paid_piece_rate_delete ON public.piece_rate_ledger;
CREATE TRIGGER trg_prevent_paid_piece_rate_delete
  BEFORE DELETE ON public.piece_rate_ledger
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_paid_piece_rate_delete();

-- ----------------------------------------------------------------------------
-- 10. IMMUTABLE AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action_code TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY (RLS) FOR ALL 6 ROLES
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'profiles', 'company_settings', 'master_models', 'workers',
    'fabric_types', 'fabric_motifs', 'surat_jalan_retur', 'fabric_rolls',
    'production_spk', 'spk_motifs', 'spk_rolls', 'remnant_permak_stock',
    'remnant_permak_tx', 'waste_logs', 'sewing_assignments', 'buttoning_assignments',
    'qc_in_process_logs', 'qc_inspections', 'steam_entries', 'finished_goods_batches',
    'finished_goods_units', 'outbound_logs', 'customer_returns', 'inventory_items',
    'inventory_transactions', 'payroll_runs', 'piece_rate_ledger', 'audit_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- Profiles: all authenticated users read active roster; only owner mutates roles/capabilities
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY profiles_owner_write ON public.profiles FOR ALL TO authenticated
  USING (public.current_user_role() = 'owner')
  WITH CHECK (public.current_user_role() = 'owner');

-- Company settings: all authenticated read; strictly owner-only write
CREATE POLICY settings_select ON public.company_settings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY settings_write ON public.company_settings FOR ALL TO authenticated
  USING (public.current_user_role() = 'owner')
  WITH CHECK (public.current_user_role() = 'owner');

-- Master models: authenticated read; owner, admin_finance capability, koordinator_produksi capability write
CREATE POLICY models_select ON public.master_models FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY models_write ON public.master_models FOR ALL TO authenticated
  USING (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_finance')
    OR public.has_capability('koordinator_produksi')
  )
  WITH CHECK (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_finance')
    OR public.has_capability('koordinator_produksi')
  );

-- Fabric & FG tables: authenticated read; owner + capability holders (admin_gudang / admin_produksi / admin_finance / koordinator_produksi)
CREATE POLICY fabric_types_select ON public.fabric_types FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY fabric_types_write ON public.fabric_types FOR ALL TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('koordinator_produksi'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('koordinator_produksi'));

CREATE POLICY fabric_motifs_select ON public.fabric_motifs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY fabric_motifs_write ON public.fabric_motifs FOR ALL TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('koordinator_produksi'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('koordinator_produksi'));

CREATE POLICY fabric_rolls_select ON public.fabric_rolls FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY fabric_rolls_write ON public.fabric_rolls FOR ALL TO authenticated
  USING (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_gudang')
    OR public.has_capability('admin_produksi')
    OR public.has_capability('admin_finance')
  )
  WITH CHECK (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_gudang')
    OR public.has_capability('admin_produksi')
    OR public.has_capability('admin_finance')
  );

CREATE POLICY sj_retur_select ON public.surat_jalan_retur FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY sj_retur_write ON public.surat_jalan_retur FOR ALL TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_finance'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_finance'));

-- SPK planning: koordinator_produksi & admin_produksi capability holders
CREATE POLICY spk_select ON public.production_spk FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY spk_write ON public.production_spk FOR ALL TO authenticated
  USING (public.has_capability('koordinator_produksi') OR public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('koordinator_produksi') OR public.has_capability('admin_produksi'));

CREATE POLICY spk_motifs_select ON public.spk_motifs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY spk_motifs_write ON public.spk_motifs FOR ALL TO authenticated
  USING (public.has_capability('koordinator_produksi') OR public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('koordinator_produksi') OR public.has_capability('admin_produksi'));

CREATE POLICY spk_rolls_select ON public.spk_rolls FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY spk_rolls_write ON public.spk_rolls FOR ALL TO authenticated
  USING (
    public.has_capability('admin_gudang')
    OR public.has_capability('koordinator_produksi')
    OR public.has_capability('admin_produksi')
  )
  WITH CHECK (
    public.has_capability('admin_gudang')
    OR public.has_capability('koordinator_produksi')
    OR public.has_capability('admin_produksi')
  );

-- Floor production tables: admin_produksi (+ koordinator_produksi, admin_finance & owner on worker roster)
CREATE POLICY workers_select ON public.workers FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY workers_write ON public.workers FOR ALL TO authenticated
  USING (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_produksi')
    OR public.has_capability('koordinator_produksi')
    OR public.has_capability('admin_finance')
  )
  WITH CHECK (
    public.current_user_role() = 'owner'
    OR public.has_capability('admin_produksi')
    OR public.has_capability('koordinator_produksi')
    OR public.has_capability('admin_finance')
  );

CREATE POLICY permak_stock_select ON public.remnant_permak_stock FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY permak_stock_insert ON public.remnant_permak_stock FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY permak_stock_update ON public.remnant_permak_stock FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY permak_stock_delete ON public.remnant_permak_stock FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY permak_tx_select ON public.remnant_permak_tx FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY permak_tx_insert ON public.remnant_permak_tx FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY permak_tx_update ON public.remnant_permak_tx FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY permak_tx_delete ON public.remnant_permak_tx FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY waste_logs_select ON public.waste_logs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY waste_logs_write ON public.waste_logs FOR ALL TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));

CREATE POLICY sewing_select ON public.sewing_assignments FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY sewing_insert ON public.sewing_assignments FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY sewing_update ON public.sewing_assignments FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY sewing_delete ON public.sewing_assignments FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY buttoning_select ON public.buttoning_assignments FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY buttoning_insert ON public.buttoning_assignments FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY buttoning_update ON public.buttoning_assignments FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY buttoning_delete ON public.buttoning_assignments FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY qc_in_process_select ON public.qc_in_process_logs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY qc_in_process_insert ON public.qc_in_process_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY qc_in_process_update ON public.qc_in_process_logs FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY qc_in_process_delete ON public.qc_in_process_logs FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY qc_select ON public.qc_inspections FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY qc_insert ON public.qc_inspections FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY qc_update ON public.qc_inspections FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY qc_delete ON public.qc_inspections FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

CREATE POLICY steam_select ON public.steam_entries FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY steam_insert ON public.steam_entries FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY steam_update ON public.steam_entries FOR UPDATE TO authenticated
  USING (public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_produksi'));
CREATE POLICY steam_delete ON public.steam_entries FOR DELETE TO authenticated
  USING (public.has_capability('admin_produksi'));

-- Finished Goods & Returns: admin_gudang & admin_produksi
CREATE POLICY fg_batches_select ON public.finished_goods_batches FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY fg_batches_insert ON public.finished_goods_batches FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY fg_batches_update ON public.finished_goods_batches FOR UPDATE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY fg_batches_delete ON public.finished_goods_batches FOR DELETE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));

CREATE POLICY fg_units_select ON public.finished_goods_units FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY fg_units_insert ON public.finished_goods_units FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY fg_units_update ON public.finished_goods_units FOR UPDATE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY fg_units_delete ON public.finished_goods_units FOR DELETE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));

CREATE POLICY outbound_select ON public.outbound_logs FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY outbound_insert ON public.outbound_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_gudang'));
CREATE POLICY outbound_update ON public.outbound_logs FOR UPDATE TO authenticated
  USING (public.has_capability('admin_gudang'))
  WITH CHECK (public.has_capability('admin_gudang'));
CREATE POLICY outbound_delete ON public.outbound_logs FOR DELETE TO authenticated
  USING (public.has_capability('admin_gudang'));

CREATE POLICY cust_returns_select ON public.customer_returns FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY cust_returns_insert ON public.customer_returns FOR INSERT TO authenticated
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY cust_returns_update ON public.customer_returns FOR UPDATE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'))
  WITH CHECK (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));
CREATE POLICY cust_returns_delete ON public.customer_returns FOR DELETE TO authenticated
  USING (public.has_capability('admin_gudang') OR public.has_capability('admin_produksi'));

-- Accessories & Spareparts: admin_inventory (including extra_capabilities on admin_gudang)
CREATE POLICY inv_items_select ON public.inventory_items FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY inv_items_write ON public.inventory_items FOR ALL TO authenticated
  USING (public.has_capability('admin_inventory'))
  WITH CHECK (public.has_capability('admin_inventory'));

CREATE POLICY inv_tx_select ON public.inventory_transactions FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY inv_tx_write ON public.inventory_transactions FOR ALL TO authenticated
  USING (public.has_capability('admin_inventory'))
  WITH CHECK (public.has_capability('admin_inventory'));

-- Payroll: STRICTLY restricted to owner & admin_finance ONLY (hidden from floor/warehouse roles!)
CREATE POLICY payroll_runs_finance ON public.payroll_runs FOR ALL TO authenticated
  USING (public.current_user_role() IN ('owner', 'admin_finance'))
  WITH CHECK (public.current_user_role() IN ('owner', 'admin_finance'));

CREATE POLICY piece_rate_select_finance ON public.piece_rate_ledger FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('owner', 'admin_finance'));
CREATE POLICY piece_rate_insert_floor_or_fin ON public.piece_rate_ledger FOR INSERT TO authenticated
  WITH CHECK (
    public.has_capability('admin_produksi')
    OR public.current_user_role() IN ('owner', 'admin_finance')
  );
CREATE POLICY piece_rate_update_finance ON public.piece_rate_ledger FOR UPDATE TO authenticated
  USING ((public.current_user_role() IN ('owner', 'admin_finance')) AND status = 'unpaid')
  WITH CHECK (public.current_user_role() IN ('owner', 'admin_finance'));

-- Audit logs: all authenticated can insert; owner & admin_finance & koordinator_produksi can read
CREATE POLICY audit_select ON public.audit_logs FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('owner', 'admin_finance', 'koordinator_produksi'));
CREATE POLICY audit_insert ON public.audit_logs FOR INSERT TO authenticated WITH CHECK (TRUE);

-- ----------------------------------------------------------------------------
-- 12. SECURITY DEFINER AUDIT LOG RPC (ANON & AUTHENTICATED EXECUTE ONLY)
-- ----------------------------------------------------------------------------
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

-- ----------------------------------------------------------------------------
-- 13. HARDEN ANON TABLE PRIVILEGES & DEFAULT ACL (SCHEMA PUBLIC)
-- ----------------------------------------------------------------------------
-- Live R1 pg_default_acl audit confirmed all 28 public tables are owned by
-- role `postgres` (with default ACL `anon=Dxtm/postgres`: TRUNCATE, REFERENCES,
-- TRIGGER, and PG17+ MAINTAIN; 0 DML). Strip non-DML table privileges for
-- `anon` in `public` and update default privileges so future `public` tables
-- never re-grant them to `anon`. Zero changes to `authenticated`,
-- `service_role`, DML grants, RLS policies, or `storage`/`realtime`/`auth`.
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
