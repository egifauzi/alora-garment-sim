import React from 'react';
import { AlertOctagon } from 'lucide-react';
import { MarqueeTextInput, NumericInput, StatusBadge } from '../../components/shared';
import { formatQcGradeBBreakdownLabel, GRADE_B_ALL_REASONS } from '../../domain/qcGradeBHelper';
import { formatSizeCountsCompact, GARMENT_SIZE_ORDER, type OpenReworkQueueItem, type QcSizeMatrixSummary } from '../../domain/qcSizeAndReworkEngine';
import { GRADE_B_REASON_LABELS, type FgTrackingMode, type GarmentSize, type GradeBReasonBreakdown, type GradeBReasonCode, type QcSizeMatrix } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface FinalQcDraft {
  passedGradeAPcs: number; reworkSeamPcs: number; reworkPanelPcs: number; permakMetersUsed: number;
  gradeBKainPcs: number; gradeBJahitPcs: number;
  gradeBCacatKainPcs?: number; gradeBHabisBahanPcs?: number; gradeBReworkPcs?: number; gradeBKesalahanPenjahitPcs?: number;
  gradeBReason: GradeBReasonCode; gradeBReasonTouched: boolean; gradeBReasonNote: string;
  rejectTailorPcs: number; rejectReasonNote: string; notes: string;
}

export const EMPTY_FINAL_QC_DRAFT: FinalQcDraft = {
  passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0,
  gradeBKainPcs: 0, gradeBJahitPcs: 0,
  gradeBCacatKainPcs: 0, gradeBHabisBahanPcs: 0, gradeBReworkPcs: 0, gradeBKesalahanPenjahitPcs: 0,
  gradeBReason: 'cacat_kain_supplier', gradeBReasonTouched: false, gradeBReasonNote: '',
  rejectTailorPcs: 0, rejectReasonNote: '', notes: '',
};

export const GRADE_B_REASON_ORDER: readonly GradeBReasonCode[] = [
  'habis_bahan', 'kesalahan_penjahit', 'cacat_kain_supplier', 'rework',
];

export function resolveAutoGradeBReason(params: {
  currentReason: GradeBReasonCode; reasonManuallyPicked: boolean;
  gradeBKainPcs: number; gradeBJahitPcs: number; routedFromPanelRework?: boolean;
}): GradeBReasonCode {
  if (params.routedFromPanelRework) return 'habis_bahan';
  if (params.reasonManuallyPicked) return params.currentReason;
  if (params.gradeBJahitPcs > 0) return 'kesalahan_penjahit';
  if (params.gradeBKainPcs > 0) return 'cacat_kain_supplier';
  return params.currentReason;
}

export interface EffectiveGradeBDraftCounts {
  cacatKainPcs: number; habisBahanPcs: number; reworkPcs: number; kesalahanPenjahitPcs: number;
  gradeBKainPcs: number; gradeBJahitPcs: number; totalGradeB: number;
  breakdown?: GradeBReasonBreakdown; primaryReason: GradeBReasonCode;
}

export function resolveEffectiveGradeBDraftCounts(draft: FinalQcDraft): EffectiveGradeBDraftCounts {
  const expCacat = draft.gradeBCacatKainPcs ?? 0;
  const expHabis = draft.gradeBHabisBahanPcs ?? 0;
  const expRework = draft.gradeBReworkPcs ?? 0;
  const expTailor = draft.gradeBKesalahanPenjahitPcs ?? 0;
  const hasExplicit = expCacat > 0 || expHabis > 0 || expRework > 0 || expTailor > 0;
  let cacatKainPcs = expCacat;
  let habisBahanPcs = expHabis;
  let reworkPcs = expRework;
  let kesalahanPenjahitPcs = expTailor;

  if (!hasExplicit && (draft.gradeBKainPcs > 0 || draft.gradeBJahitPcs > 0)) {
    kesalahanPenjahitPcs = draft.gradeBJahitPcs;
    if (draft.gradeBKainPcs > 0) {
      if (draft.gradeBReason === 'habis_bahan') habisBahanPcs = draft.gradeBKainPcs;
      else if (draft.gradeBReason === 'rework') reworkPcs = draft.gradeBKainPcs;
      else cacatKainPcs = draft.gradeBKainPcs;
    }
  }

  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs;
  const gradeBJahitPcs = kesalahanPenjahitPcs;
  const totalGradeB = gradeBKainPcs + gradeBJahitPcs;
  const rawMap: Record<GradeBReasonCode, number> = {
    cacat_kain_supplier: cacatKainPcs, habis_bahan: habisBahanPcs, rework: reworkPcs, kesalahan_penjahit: kesalahanPenjahitPcs, lainnya: 0,
  };
  const breakdown: GradeBReasonBreakdown = {};
  const activeReasons: GradeBReasonCode[] = [];
  for (const code of GRADE_B_ALL_REASONS) {
    if (rawMap[code] > 0) { breakdown[code] = rawMap[code]; activeReasons.push(code); }
  }
  const primaryReason: GradeBReasonCode =
    activeReasons.length === 1 ? activeReasons[0] : kesalahanPenjahitPcs > 0 ? 'kesalahan_penjahit' : activeReasons[0] ?? draft.gradeBReason;
  return {
    cacatKainPcs, habisBahanPcs, reworkPcs, kesalahanPenjahitPcs, gradeBKainPcs, gradeBJahitPcs, totalGradeB,
    breakdown: activeReasons.length > 0 ? breakdown : undefined, primaryReason,
  };
}

export function buildGradeBDraftPatch(
  draft: FinalQcDraft,
  nextCounts: Partial<{ cacatKainPcs: number; habisBahanPcs: number; reworkPcs: number; kesalahanPenjahitPcs: number }>,
): Partial<FinalQcDraft> {
  const cur = resolveEffectiveGradeBDraftCounts(draft);
  const cacatKainPcs = nextCounts.cacatKainPcs ?? cur.cacatKainPcs;
  const habisBahanPcs = nextCounts.habisBahanPcs ?? cur.habisBahanPcs;
  const reworkPcs = nextCounts.reworkPcs ?? cur.reworkPcs;
  const kesalahanPenjahitPcs = nextCounts.kesalahanPenjahitPcs ?? cur.kesalahanPenjahitPcs;
  const gradeBKainPcs = cacatKainPcs + habisBahanPcs + reworkPcs;
  const gradeBJahitPcs = kesalahanPenjahitPcs;
  const active: GradeBReasonCode[] = [];
  if (cacatKainPcs > 0) active.push('cacat_kain_supplier');
  if (habisBahanPcs > 0) active.push('habis_bahan');
  if (reworkPcs > 0) active.push('rework');
  if (kesalahanPenjahitPcs > 0) active.push('kesalahan_penjahit');
  const gradeBReason: GradeBReasonCode =
    active.length === 1 ? active[0] : kesalahanPenjahitPcs > 0 ? 'kesalahan_penjahit' : active[0] ?? draft.gradeBReason;
  return {
    gradeBCacatKainPcs: cacatKainPcs, gradeBHabisBahanPcs: habisBahanPcs,
    gradeBReworkPcs: reworkPcs, gradeBKesalahanPenjahitPcs: kesalahanPenjahitPcs,
    gradeBKainPcs, gradeBJahitPcs, gradeBReason, gradeBReasonTouched: true,
  };
}

export function buildFinalQcConfirmDetails(d: FinalQcDraft): Array<{ label: string; value: string }> {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel = formatQcGradeBBreakdownLabel({ gradeBReason: eff.primaryReason, gradeBReasonBreakdown: eff.breakdown }) ?? GRADE_B_REASON_LABELS[eff.primaryReason];
  const details: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: `${d.passedGradeAPcs} Pcs` },
    { label: 'Rework (Tanpa / Pakai Kain Permak)', value: `${d.reworkSeamPcs} Pcs / ${d.reworkPanelPcs} Pcs (${d.permakMetersUsed} m)` },
    { label: 'Grade B (Kain / Jahit)', value: eff.totalGradeB > 0 ? `${eff.gradeBKainPcs} Pcs / ${eff.gradeBJahitPcs} Pcs (${reasonLabel})` : '0 Pcs / 0 Pcs' },
  ];
  if (d.rejectTailorPcs > 0) details.push({ label: 'Reject', value: `${d.rejectTailorPcs} Pcs${d.rejectReasonNote.trim() ? ` (${d.rejectReasonNote.trim()})` : ''}` });
  return details;
}

export function buildFinalQcSavedSummary(d: FinalQcDraft, uninspectedCap: number): string {
  const eff = resolveEffectiveGradeBDraftCounts(d);
  const reasonLabel = formatQcGradeBBreakdownLabel({ gradeBReason: eff.primaryReason, gradeBReasonBreakdown: eff.breakdown }) ?? GRADE_B_REASON_LABELS[eff.primaryReason];
  const parts: string[] = [];
  if (d.passedGradeAPcs > 0) parts.push(`Lolos Grade A ${d.passedGradeAPcs} Pcs`);
  if (d.reworkSeamPcs + d.reworkPanelPcs > 0) parts.push(`Rework ${d.reworkSeamPcs + d.reworkPanelPcs} Pcs`);
  if (eff.totalGradeB > 0) parts.push(`Grade B ${eff.totalGradeB} Pcs (${reasonLabel})`);
  if (d.rejectTailorPcs > 0) parts.push(`Reject ${d.rejectTailorPcs} Pcs`);
  const nextRem = Math.max(0, uninspectedCap - (d.passedGradeAPcs + eff.totalGradeB + d.rejectTailorPcs));
  return `Tersimpan: ${parts.join(', ')} • Sisa Belum QC: ${nextRem} Pcs`;
}

export function computeResolvesReworkBySize(
  activeReworkItem: OpenReworkQueueItem | null,
  sizeMatrix: QcSizeMatrix,
  totalFinalized: number,
): Partial<Record<GarmentSize, number>> | undefined {
  if (!activeReworkItem || totalFinalized <= 0) return undefined;
  const out: Partial<Record<GarmentSize, number>> = {};
  let allocated = 0;
  for (const sz of GARMENT_SIZE_ORDER) {
    const fin = sizeMatrix[sz].gradeA + sizeMatrix[sz].gradeB + sizeMatrix[sz].reject;
    const openSz = activeReworkItem.openReworkBySize[sz] ?? 0;
    if (openSz > 0 && fin > 0) { const take = Math.min(openSz, fin); out[sz] = take; allocated += take; }
  }
  let rem = Math.max(0, Math.min(activeReworkItem.openReworkPcs, totalFinalized) - allocated);
  for (const sz of GARMENT_SIZE_ORDER) {
    if (rem <= 0) break;
    const spare = Math.max(0, sizeMatrix[sz].gradeA + sizeMatrix[sz].gradeB + sizeMatrix[sz].reject - (out[sz] ?? 0));
    if (spare > 0) { const take = Math.min(rem, spare); out[sz] = (out[sz] ?? 0) + take; rem -= take; }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function buildMatrixQcConfirmDetails(params: {
  summary: QcSizeMatrixSummary; permakMetersUsed: number; fgTrackingMode: FgTrackingMode;
  fgRackLocation: string; gradeBRackLocation: string; rejectStorageLocation: string;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
}): Array<{ label: string; value: string }> {
  const { summary, permakMetersUsed, fgTrackingMode, fgRackLocation, gradeBRackLocation, rejectStorageLocation, resolvesReworkBySize } = params;
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: summary.totalGradeA > 0 ? `${summary.totalGradeA} Pcs (${formatSizeCountsCompact(summary.gradeABySize)})` : '0 Pcs' },
  ];
  if (summary.totalGradeB > 0) rows.push({ label: 'Grade B', value: `${summary.totalGradeB} Pcs (${formatSizeCountsCompact(summary.gradeBBySize)})` });
  if (summary.totalRework > 0) rows.push({ label: 'Rework ke Penjahit', value: `${summary.totalRework} Pcs (${formatSizeCountsCompact(summary.reworkBySize)})${permakMetersUsed > 0 ? ` • Permak ${formatQty(permakMetersUsed, 'm')}` : ''}` });
  if (summary.totalReject > 0) rows.push({ label: 'Reject (Area Reject Fisik)', value: `${summary.totalReject} Pcs (${formatSizeCountsCompact(summary.rejectBySize)}) • ${rejectStorageLocation.trim().toUpperCase() || 'BP-REJECT-01'}` });
  if (summary.totalGradeA + summary.totalGradeB > 0) {
    const rackA = fgRackLocation.trim().toUpperCase() || 'BP-FG-A1';
    const rackB = gradeBRackLocation.trim().toUpperCase() || 'BP-FG-GRADE-B';
    rows.push({ label: 'Label QR Barang Jadi', value: `${fgTrackingMode === 'per_pcs' ? 'Per-Pcs Polybag' : 'Per-Batch per Ukuran'} • Rak A: ${rackA}${summary.totalGradeB > 0 ? ` / Rak B: ${rackB}` : ''}` });
  }
  if (resolvesReworkBySize) rows.push({ label: 'Menyelesaikan Rework', value: formatSizeCountsCompact(resolvesReworkBySize) });
  return rows;
}

const GRADE_B_FIELDS = [
  { key: 'cacatKainPcs', code: 'cacat_kain_supplier', id: 'final-qc-gradeb-cacat-kain', name: 'gradeBCacatKainPcs', label: 'Cacat Kain Supplier (Pcs)', short: 'Cacat Kain Supplier', aria: 'Grade B Cacat Kain Supplier (Pcs)', danger: false },
  { key: 'habisBahanPcs', code: 'habis_bahan', id: 'final-qc-gradeb-habis-bahan', name: 'gradeBHabisBahanPcs', label: 'Habis Bahan / Permak Habis (Pcs)', short: 'Habis Bahan', aria: 'Grade B Habis Bahan atau Permak Habis (Pcs)', danger: false },
  { key: 'reworkPcs', code: 'rework', id: 'final-qc-gradeb-rework', name: 'gradeBReworkPcs', label: 'Hasil Rework (Pcs)', short: 'Hasil Rework', aria: 'Grade B Hasil Rework (Pcs)', danger: false },
  { key: 'kesalahanPenjahitPcs', code: 'kesalahan_penjahit', id: 'final-qc-gradeb-kesalahan-penjahit', name: 'gradeBKesalahanPenjahitPcs', label: 'Kesalahan Penjahit (Pcs)', short: 'Kesalahan Penjahit', aria: 'Grade B Kesalahan Penjahit (Pcs)', danger: true },
] as const;

export interface QcGradeBAndRejectSectionProps {
  canWrite: boolean; uninspectedCap: number; draft: FinalQcDraft;
  onPatchDraft: (patch: Partial<FinalQcDraft>) => void;
  totalGradeBFromMatrix?: number; totalRejectFromMatrix?: number;
  rejectStorageLocation?: string; onChangeRejectStorageLocation?: (loc: string) => void;
}

const TEXT_INPUT_CLS = 'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60';

export const QcGradeBAndRejectSection: React.FC<QcGradeBAndRejectSectionProps> = ({
  canWrite, uninspectedCap, draft, onPatchDraft,
  totalGradeBFromMatrix, totalRejectFromMatrix, rejectStorageLocation = 'BP-REJECT-01', onChangeRejectStorageLocation,
}) => {
  const disabled = !canWrite || uninspectedCap <= 0;
  const eff = resolveEffectiveGradeBDraftCounts(draft);
  const { gradeBReasonNote, rejectTailorPcs, rejectReasonNote } = draft;
  const isMatrixMode = totalGradeBFromMatrix !== undefined || totalRejectFromMatrix !== undefined;
  const targetGradeB = totalGradeBFromMatrix ?? 0;
  const targetReject = totalRejectFromMatrix ?? 0;

  const renderGradeBField = (f: (typeof GRADE_B_FIELDS)[number], maxVal: number) => (
    <div key={f.id}>
      <label htmlFor={f.id} className={`mb-1 block text-xs font-semibold ${f.danger ? 'text-alora-danger-ink' : 'text-[#14171A]'}`}>{f.label}</label>
      <NumericInput id={f.id} name={f.name} value={eff[f.key]} onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { [f.key]: v }))} min={0} max={maxVal} showStepper disabled={disabled} ariaLabel={f.aria} inputClassName={`rounded-xl font-bold text-[#14171A] ${f.danger ? 'border-alora-danger-border' : 'border-alora-border-strong'}`} />
    </div>
  );

  const gradeBNoteField = (
    <div>
      <label htmlFor="final-qc-gradeb-note" className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Alasan Grade B (Opsional)</label>
      <MarqueeTextInput id="final-qc-gradeb-note" name="gradeBReasonNote" type="text" autoComplete="off" disabled={disabled} value={gradeBReasonNote} onChange={(e) => onPatchDraft({ gradeBReasonNote: e.target.value })} placeholder="Cth: 1 pcs serat kain, 1 pcs jahitan miring" className={TEXT_INPUT_CLS} />
    </div>
  );

  const rejectNoteField = (label: string) => (
    <div>
      <label htmlFor="final-qc-reject-note" className="mb-1 block text-xs font-semibold text-[#14171A]">{label}</label>
      <MarqueeTextInput id="final-qc-reject-note" name="rejectReasonNote" type="text" autoComplete="off" disabled={disabled} value={rejectReasonNote} onChange={(e) => onPatchDraft({ rejectReasonNote: e.target.value })} placeholder="Cth: Salah potong lengan fatal / sobek tak bisa dipermak" className={TEXT_INPUT_CLS} />
    </div>
  );

  if (isMatrixMode) {
    if (targetGradeB <= 0 && targetReject <= 0) return null;
    const assignAllGradeB = (reason: GradeBReasonCode) =>
      onPatchDraft(buildGradeBDraftPatch(draft, {
        cacatKainPcs: reason === 'cacat_kain_supplier' ? targetGradeB : 0, habisBahanPcs: reason === 'habis_bahan' ? targetGradeB : 0,
        reworkPcs: reason === 'rework' ? targetGradeB : 0, kesalahanPenjahitPcs: reason === 'kesalahan_penjahit' ? targetGradeB : 0,
      }));
    return (
      <div className="space-y-3">
        {targetGradeB > 0 ? (
          <div className="space-y-3 rounded-xl border border-alora-border-strong bg-alora-linen p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14171A]">Rincian Alasan Grade B</span>
              <StatusBadge label={`Alasan Grade B: ${eff.totalGradeB} / ${targetGradeB} Pcs`} tone={eff.totalGradeB === targetGradeB ? 'success' : eff.totalGradeB === 0 ? 'neutral' : 'danger'} size="sm" />
            </div>
            {canWrite ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-[#334155]">Isi cepat ({targetGradeB} Pcs):</span>
                {GRADE_B_FIELDS.map((f) => (
                  <button key={f.code} type="button" onClick={() => assignAllGradeB(f.code)} className="inline-flex min-h-11 sm:min-h-10 items-center rounded-lg border border-alora-border-strong bg-white px-2.5 py-1 text-xs font-semibold text-alora-navy hover:bg-alora-stone">{f.short}</button>
                ))}
              </div>
            ) : null}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">{GRADE_B_FIELDS.map((f) => renderGradeBField(f, targetGradeB))}</div>
            {gradeBNoteField}
          </div>
        ) : null}
        {targetReject > 0 ? (
          <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-1.5"><AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" /><span className="text-xs font-bold text-alora-danger-ink">Reject</span></div>
              <span className="rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold tabular-nums text-alora-danger-ink">{targetReject} Pcs Reject</span>
            </div>
            <p className="text-xs text-[#334155]">Barang tidak layak jual • Tidak masuk stok Gudang Jadi • Dicatat terpisah di area reject fisik.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="final-qc-reject-location" className="mb-1 block text-xs font-semibold text-[#14171A]">Lokasi Simpan Fisik Reject</label>
                <input id="final-qc-reject-location" name="rejectStorageLocation" type="text" autoComplete="off" disabled={disabled} value={rejectStorageLocation} onChange={(e) => onChangeRejectStorageLocation?.(e.target.value.toUpperCase())} placeholder="BP-REJECT-01" className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-danger-border bg-white px-3 py-2 text-xs font-bold uppercase tracking-[0.02em] tabular-nums text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
              </div>
              {rejectNoteField('Catatan Alasan Reject (Opsional)')}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2.5 rounded-xl border border-alora-border-strong bg-alora-linen p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-[#14171A]">Grade B — Bukan Kesalahan Penjahit</span>
          <span className="text-xs font-medium text-[#334155]">Faktor bahan, sisa kain, atau hasil perbaikan</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{GRADE_B_FIELDS.slice(0, 3).map((f) => renderGradeBField(f, uninspectedCap))}</div>
      </div>
      <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-bold text-alora-danger-ink">Grade B — Tanggung Jawab Penjahit</span>
          <span className="text-xs font-medium text-alora-danger-ink">Dicatat sebagai temuan mutu jahitan pada laporan QC</span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {renderGradeBField(GRADE_B_FIELDS[3], uninspectedCap)}
          {gradeBNoteField}
        </div>
      </div>
      <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-white p-3.5 shadow-2xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-1.5"><AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" /><span className="text-xs font-bold text-alora-danger-ink">Reject</span></div>
          {rejectTailorPcs > 0 ? <span className="rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold tabular-nums text-alora-danger-ink">{rejectTailorPcs} Pcs Reject</span> : null}
        </div>
        <p className="text-xs text-[#334155]">Barang tidak layak jual • Tidak masuk stok Gudang Jadi • Dicatat terpisah pada laporan QC.</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="final-qc-reject-pcs" className="mb-1 block text-xs font-semibold text-[#14171A]">Jumlah Reject (Pcs)</label>
            <NumericInput id="final-qc-reject-pcs" name="rejectTailorPcs" value={rejectTailorPcs} onChange={(v) => onPatchDraft({ rejectTailorPcs: v })} min={0} max={uninspectedCap} showStepper disabled={disabled} ariaLabel="Jumlah Reject (Pcs)" inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]" />
          </div>
          {rejectNoteField('Catatan Reject (Opsional)')}
        </div>
      </div>
    </div>
  );
};
