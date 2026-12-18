import React, { useEffect, useRef } from 'react';
import { AlertOctagon } from 'lucide-react';
import { AloraSelect, MarqueeTextInput, NumericInput, StatusBadge, type AloraSelectOption } from '../../components/shared';
import type { GradeBReasonCode } from '../../types';
import {
  buildClearedGradeBDraftPatch,
  buildGradeBDraftPatch,
  buildSingleReasonGradeBPatch,
  GRADE_B_FIELDS,
  resolveEffectiveGradeBDraftCounts,
  type FinalQcDraft,
} from './qcGradeBDraftHelpers';

export * from './qcGradeBDraftHelpers';
export * from './qcMatrixSubmissionHelpers';

export interface QcGradeBAndRejectSectionProps {
  canWrite: boolean;
  uninspectedCap: number;
  draft: FinalQcDraft;
  onPatchDraft: (patch: Partial<FinalQcDraft>) => void;
  onSilentPatchDraft?: (patch: Partial<FinalQcDraft>) => void;
  totalGradeBFromMatrix?: number;
  totalRejectFromMatrix?: number;
  rejectStorageLocation?: string;
  onChangeRejectStorageLocation?: (loc: string) => void;
}

const TEXT_INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60';

const SINGLE_REASON_OPTIONS: AloraSelectOption[] = [
  { value: '', label: 'Pilih alasan Grade B...' },
  { value: 'cacat_kain_supplier', label: 'Cacat Kain Supplier' },
  { value: 'habis_bahan', label: 'Habis Bahan / Permak Habis' },
  { value: 'rework', label: 'Hasil Rework' },
  { value: 'kesalahan_penjahit', label: 'Kesalahan Penjahit' },
  { value: 'lainnya', label: 'Lainnya (Tulis alasan sendiri)' },
];

export const QcGradeBAndRejectSection: React.FC<QcGradeBAndRejectSectionProps> = ({
  canWrite,
  uninspectedCap,
  draft,
  onPatchDraft,
  onSilentPatchDraft,
  totalGradeBFromMatrix,
  totalRejectFromMatrix,
  rejectStorageLocation = 'BP-REJECT-01',
  onChangeRejectStorageLocation,
}) => {
  const disabled = !canWrite || uninspectedCap <= 0;
  const eff = resolveEffectiveGradeBDraftCounts(draft);
  const { gradeBReasonNote, rejectTailorPcs, rejectReasonNote } = draft;
  const isMatrixMode = totalGradeBFromMatrix !== undefined || totalRejectFromMatrix !== undefined;
  const targetGradeB = totalGradeBFromMatrix ?? 0;
  const targetReject = totalRejectFromMatrix ?? 0;
  const isSplitMode = targetGradeB >= 2 && (Boolean(draft.gradeBSplitMode) || eff.activeReasons.length >= 2);
  const selectedSingleReason: GradeBReasonCode | '' =
    eff.activeReasons.length === 1 ? eff.activeReasons[0] : '';
  const customIsTailor = draft.gradeBCustomIsTailorFault === true;

  const hasStaleGradeB =
    eff.totalGradeB > 0 ||
    Boolean(draft.gradeBSplitMode) ||
    Boolean(draft.gradeBCustomReasonLabel) ||
    Boolean(draft.gradeBReasonNote) ||
    draft.gradeBCustomIsTailorFault === true;

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const onPatchDraftRef = useRef(onPatchDraft);
  onPatchDraftRef.current = onPatchDraft;
  const onSilentPatchDraftRef = useRef(onSilentPatchDraft);
  onSilentPatchDraftRef.current = onSilentPatchDraft;

  useEffect(() => {
    if (!isMatrixMode) return;
    const applyAutoPatch = onSilentPatchDraftRef.current ?? onPatchDraftRef.current;
    if (targetGradeB <= 0) {
      if (hasStaleGradeB) {
        applyAutoPatch(buildClearedGradeBDraftPatch(draftRef.current));
      }
      return;
    }
    if (targetGradeB === 1 && (draft.gradeBSplitMode || eff.activeReasons.length >= 2)) {
      const keep = eff.activeReasons.length === 1 ? eff.activeReasons[0] : '';
      applyAutoPatch(
        keep
          ? { ...buildSingleReasonGradeBPatch(draftRef.current, keep, 1), gradeBSplitMode: false }
          : buildClearedGradeBDraftPatch(draftRef.current),
      );
      return;
    }
    if (!isSplitMode && eff.activeReasons.length === 1 && eff.totalGradeB !== targetGradeB) {
      applyAutoPatch(
        buildSingleReasonGradeBPatch(draftRef.current, eff.activeReasons[0], targetGradeB),
      );
    }
  }, [isMatrixMode, targetGradeB, isSplitMode, hasStaleGradeB, draft.gradeBSplitMode, eff.activeReasons.length, eff.activeReasons[0], eff.totalGradeB]);

  const renderGradeBField = (f: (typeof GRADE_B_FIELDS)[number], maxVal: number) => (
    <div key={f.id}>
      <label htmlFor={f.id} className={`mb-1 block text-xs font-semibold ${f.danger ? 'text-alora-danger-ink' : 'text-[#14171A]'}`}>
        {f.label}
      </label>
      <NumericInput
        id={f.id}
        name={f.name}
        value={eff[f.key]}
        onChange={(v) => onPatchDraft(buildGradeBDraftPatch(draft, { [f.key]: v }))}
        min={0}
        max={maxVal}
        showStepper
        disabled={disabled}
        ariaLabel={f.aria}
        inputClassName={`rounded-xl font-bold text-[#14171A] ${f.danger ? 'border-alora-danger-border' : 'border-alora-border-strong'}`}
      />
    </div>
  );

  const gradeBNoteField = (
    <div>
      <label htmlFor="final-qc-gradeb-note" className="mb-1 block text-xs font-semibold text-[#14171A]">
        Catatan Alasan Grade B (Opsional)
      </label>
      <MarqueeTextInput
        id="final-qc-gradeb-note"
        name="gradeBReasonNote"
        type="text"
        autoComplete="off"
        disabled={disabled}
        value={gradeBReasonNote}
        onChange={(e) => onPatchDraft({ gradeBReasonNote: e.target.value })}
        placeholder="Cth: 1 pcs serat kain, 1 pcs jahitan miring"
        className={TEXT_INPUT_CLS}
      />
    </div>
  );

  const rejectNoteField = (label: string) => (
    <div>
      <label htmlFor="final-qc-reject-note" className="mb-1 block text-xs font-semibold text-[#14171A]">
        {label}
      </label>
      <MarqueeTextInput
        id="final-qc-reject-note"
        name="rejectReasonNote"
        type="text"
        autoComplete="off"
        disabled={disabled}
        value={rejectReasonNote}
        onChange={(e) => onPatchDraft({ rejectReasonNote: e.target.value })}
        placeholder="Cth: Salah potong lengan fatal / sobek tak bisa dipermak"
        className={TEXT_INPUT_CLS}
      />
    </div>
  );

  if (isMatrixMode) {
    if (targetGradeB <= 0 && targetReject <= 0) return null;
    const showCustomInputs =
      (!isSplitMode && selectedSingleReason === 'lainnya') || (isSplitMode && eff.lainnyaPcs > 0);
    const badgeTone =
      eff.totalGradeB === targetGradeB ? 'success' : eff.totalGradeB === 0 ? 'warning' : 'danger';

    return (
      <div className="space-y-3">
        {targetGradeB > 0 ? (
          <div className="space-y-3 rounded-xl border border-alora-border-strong bg-alora-linen p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#14171A]">Rincian Alasan Grade B</span>
              <StatusBadge label={`Alasan Grade B: ${eff.totalGradeB} / ${targetGradeB} Pcs`} tone={badgeTone} size="sm" />
            </div>

            {!isSplitMode ? (
              <div className="space-y-2">
                <div>
                  <label htmlFor="final-qc-gradeb-reason" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Alasan Grade B
                  </label>
                  <AloraSelect
                    id="final-qc-gradeb-reason"
                    name="gradeBReasonSelect"
                    aria-label="Alasan Grade B"
                    value={selectedSingleReason}
                    options={SINGLE_REASON_OPTIONS}
                    placeholder="Pilih alasan Grade B..."
                    searchable={false}
                    disabled={disabled}
                    onChange={(e) => {
                      const picked = e.target.value as GradeBReasonCode | '';
                      onPatchDraft(buildSingleReasonGradeBPatch(draft, picked, targetGradeB));
                    }}
                    className="w-full min-w-0 font-semibold"
                  />
                </div>
                {targetGradeB >= 2 && canWrite ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onPatchDraft({ gradeBSplitMode: true })}
                    className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Pecah ke beberapa alasan
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="alora-odd-last-full-all grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {GRADE_B_FIELDS.map((f) => renderGradeBField(f, targetGradeB))}
                </div>
                {canWrite ? (
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      const keep = eff.activeReasons.length === 1 ? eff.activeReasons[0] : '';
                      onPatchDraft({
                        ...buildSingleReasonGradeBPatch(draft, keep, targetGradeB),
                        gradeBSplitMode: false,
                      });
                    }}
                    className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Gunakan 1 alasan saja
                  </button>
                ) : null}
              </div>
            )}

            {showCustomInputs ? (
              <div className="space-y-2.5 rounded-xl border border-alora-border bg-white p-3">
                <div>
                  <label htmlFor="final-qc-gradeb-custom-label" className="mb-1 block text-xs font-semibold text-[#14171A]">
                    Tulis alasan Grade B
                  </label>
                  <MarqueeTextInput
                    id="final-qc-gradeb-custom-label"
                    name="gradeBCustomReasonLabel"
                    type="text"
                    required
                    autoComplete="off"
                    disabled={disabled}
                    value={draft.gradeBCustomReasonLabel ?? ''}
                    onChange={(e) => onPatchDraft({ gradeBCustomReasonLabel: e.target.value })}
                    placeholder="Contoh: Noda tinta, sablon miring, kancing lepas"
                    className={TEXT_INPUT_CLS}
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[#14171A]">Kategori tanggung jawab</span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={!customIsTailor}
                      onClick={() => onPatchDraft(buildGradeBDraftPatch(draft, { customIsTailorFault: false }))}
                      className={`inline-flex min-h-11 sm:min-h-10 min-w-0 items-center justify-center rounded-xl border px-2 py-2 text-center text-[0.6875rem] font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-55 sm:px-3 sm:text-xs ${
                        !customIsTailor
                          ? 'border-alora-navy bg-alora-stone text-alora-navy'
                          : 'border-alora-border-strong bg-white text-[#334155] hover:bg-alora-linen'
                      }`}
                    >
                      Bukan kesalahan penjahit
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-pressed={customIsTailor}
                      onClick={() => onPatchDraft(buildGradeBDraftPatch(draft, { customIsTailorFault: true }))}
                      className={`inline-flex min-h-11 sm:min-h-10 min-w-0 items-center justify-center rounded-xl border px-2 py-2 text-center text-[0.6875rem] font-semibold leading-tight transition-colors disabled:cursor-not-allowed disabled:opacity-55 sm:px-3 sm:text-xs ${
                        customIsTailor
                          ? 'border-alora-danger bg-alora-danger-soft text-alora-danger-ink'
                          : 'border-alora-border-strong bg-white text-[#334155] hover:bg-alora-linen'
                      }`}
                    >
                      Kesalahan penjahit
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {gradeBNoteField}
          </div>
        ) : null}

        {targetReject > 0 ? (
          <div className="space-y-2.5 rounded-xl border border-alora-danger-border bg-white p-3.5 shadow-2xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
                <span className="text-xs font-bold text-alora-danger-ink">Reject</span>
              </div>
              <span className="rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold tabular-nums text-alora-danger-ink">
                {targetReject} Pcs Reject
              </span>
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {GRADE_B_FIELDS.slice(0, 3).map((f) => renderGradeBField(f, uninspectedCap))}
        </div>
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
          <div className="flex items-center gap-1.5">
            <AlertOctagon className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
            <span className="text-xs font-bold text-alora-danger-ink">Reject</span>
          </div>
          {rejectTailorPcs > 0 ? (
            <span className="rounded-md border border-alora-danger-border bg-alora-danger-badge px-2 py-0.5 text-xs font-semibold tabular-nums text-alora-danger-ink">
              {rejectTailorPcs} Pcs Reject
            </span>
          ) : null}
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
