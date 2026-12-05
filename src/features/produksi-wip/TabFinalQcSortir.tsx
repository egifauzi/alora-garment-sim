import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
import type {
  ActionResult,
  ButtoningAssignment,
  CustomerReturn,
  FabricMotif,
  FinishedGoodsBatch,
  GarmentGrade,
  MasterModel,
  ProductionSpk,
  QcInspection,
  RemnantPermakStock,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { getUninspectedAssignmentPcs, validateQcInspectionInput } from '../../domain/quotaGuards';
import { formatQty } from '../../utils/formatters';
import { ConfirmDialog, EntityThumbnail, StatusBadge } from '../../components/shared';
import { CustomerReturnQcCard } from './CustomerReturnQcCard';
import { QcInspectionHistoryTable, QcQueueSidebar } from './QcQueueSidebar';

export interface TabFinalQcSortirProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  remnantPermakStocks: RemnantPermakStock[];
  customerReturns: CustomerReturn[];
  fgBatches: FinishedGoodsBatch[];
  onRecordQcInspection: (params: {
    sewingAssignmentId: string;
    buttoningAssignmentId?: string;
    passedGradeAPcs: number;
    reworkSeamPcs: number;
    reworkPanelPcs: number;
    permakMetersUsed: number;
    gradeBKainPcs: number;
    gradeBJahitPcs: number;
    idempotencyKey?: string;
    notes?: string;
  }) => ActionResult<QcInspection>;
  onResolveCustomerReturnQc: (params: { returnId: string; finalGrade: GarmentGrade }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

const EMPTY_DRAFT = { passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, notes: '' };

export const TabFinalQcSortir: React.FC<TabFinalQcSortirProps> = ({
  canWrite, spks, spkMotifs, models, fabricMotifs, workers,
  sewingAssignments, buttoningAssignments, qcInspections, remnantPermakStocks,
  customerReturns, fgBatches, onRecordQcInspection, onResolveCustomerReturnQc, onFeedback,
}) => {
  const inspectableRows = useMemo(
    () => sewingAssignments.map((sa) => ({ assignment: sa, uninspectedPcs: getUninspectedAssignmentPcs(sa, qcInspections) })),
    [sewingAssignments, qcInspections]
  );

  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>(
    () => inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ?? sewingAssignments[0]?.id ?? ''
  );
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const { passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed, gradeBKainPcs, gradeBJahitPcs, notes } = draft;
  const [confirmQcOpen, setConfirmQcOpen] = useState(false);
  const [draftSeq, setDraftSeq] = useState<number>(1);
  const [inlineSavedSummary, setInlineSavedSummary] = useState<string | null>(null);

  const selectedEntry = useMemo(
    () => inspectableRows.find((r) => r.assignment.id === selectedAssignmentId) ?? inspectableRows[0],
    [inspectableRows, selectedAssignmentId]
  );

  const patchDraft = (patch: Partial<typeof EMPTY_DRAFT>) => {
    if (inlineSavedSummary) setInlineSavedSummary(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const resetDraftInputs = () => {
    setDraft(EMPTY_DRAFT);
    setDraftSeq((s) => s + 1);
  };

  useEffect(() => {
    if (!inspectableRows.some((r) => r.assignment.id === selectedAssignmentId)) {
      setSelectedAssignmentId(
        inspectableRows.find((r) => r.uninspectedPcs > 0)?.assignment.id ??
          inspectableRows[0]?.assignment.id ??
          ''
      );
    }
  }, [inspectableRows, selectedAssignmentId]);

  useEffect(() => {
    if (!selectedEntry) return;
    resetDraftInputs();
    setInlineSavedSummary(null);
  }, [selectedEntry?.assignment.id]);

  const activeSa = selectedEntry?.assignment;
  const uninspectedCap = selectedEntry?.uninspectedPcs ?? 0;
  const nextPendingRow = useMemo(
    () => inspectableRows.find((r) => r.uninspectedPcs > 0 && r.assignment.id !== activeSa?.id),
    [inspectableRows, activeSa?.id]
  );
  const activeSpk = activeSa ? spks.find((s) => s.id === activeSa.spkId) : undefined;
  const activeModel = activeSpk ? models.find((m) => m.id === activeSpk.modelId) : undefined;
  const activeSm = activeSa ? spkMotifs.find((m) => m.id === activeSa.spkMotifId) : undefined;
  const activeMotif = activeSm ? fabricMotifs.find((f) => f.id === activeSm.motifId) : undefined;
  const activeWorker = activeSa ? workers.find((w) => w.id === activeSa.workerId) : undefined;

  const permakBalanceMeters = useMemo(
    () => (activeSm ? remnantPermakStocks.find((r) => r.motifId === activeSm.motifId)?.balanceMeters ?? 0 : 0),
    [activeSm, remnantPermakStocks]
  );

  const matchedBtnAssignment = useMemo(
    () =>
      activeSa
        ? buttoningAssignments.find((b) => b.sewingAssignmentId === activeSa.id) ??
          buttoningAssignments.find((b) => b.spkMotifId === activeSa.spkMotifId)
        : undefined,
    [activeSa, buttoningAssignments]
  );

  const totalActioned = passedGradeAPcs + reworkSeamPcs + reworkPanelPcs + gradeBKainPcs + gradeBJahitPcs;
  const panelReworkBlocked =
    reworkPanelPcs > 0 &&
    (permakBalanceMeters <= 0 || permakMetersUsed <= 0 || permakMetersUsed > permakBalanceMeters + 1e-6);

  const liveValidation = useMemo(() => {
    if (!activeSa || !activeSm || !activeSpk) return null;
    return validateQcInspectionInput({
      assignment: activeSa,
      motifId: activeSm.motifId,
      titikKancing: activeSpk.titikKancing,
      buttoningAssignments,
      qcInspections,
      remnantStocks: remnantPermakStocks,
      passedGradeAPcs,
      reworkSeamPcs,
      reworkPanelPcs,
      permakMetersUsed,
      gradeBKainPcs,
      gradeBJahitPcs,
    });
  }, [activeSa, activeSm, activeSpk, buttoningAssignments, qcInspections, remnantPermakStocks, passedGradeAPcs, reworkSeamPcs, reworkPanelPcs, permakMetersUsed, gradeBKainPcs, gradeBJahitPcs]);

  const routePanelReworkToGradeB = (kind: 'kain' | 'jahit') => {
    const qty = reworkPanelPcs;
    patchDraft(
      kind === 'kain'
        ? { reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: gradeBKainPcs + qty }
        : { reworkPanelPcs: 0, permakMetersUsed: 0, gradeBJahitPcs: gradeBJahitPcs + qty }
    );
  };

  const handleConfirmQc = () => {
    setConfirmQcOpen(false);
    if (!activeSa) return;
    const res = onRecordQcInspection({
      sewingAssignmentId: activeSa.id,
      buttoningAssignmentId: matchedBtnAssignment?.id,
      passedGradeAPcs,
      reworkSeamPcs,
      reworkPanelPcs,
      permakMetersUsed: reworkPanelPcs > 0 ? permakMetersUsed : 0,
      gradeBKainPcs,
      gradeBJahitPcs,
      idempotencyKey: `qc-draft-${activeSa.id}-${draftSeq}`,
      notes: notes.trim() || undefined,
    });
    if (res.ok) {
      const parts: string[] = [];
      if (passedGradeAPcs > 0) parts.push(`Lolos Grade A ${passedGradeAPcs} Pcs`);
      if (reworkSeamPcs + reworkPanelPcs > 0) parts.push(`Rework ${reworkSeamPcs + reworkPanelPcs} Pcs`);
      if (gradeBKainPcs + gradeBJahitPcs > 0) parts.push(`Grade B ${gradeBKainPcs + gradeBJahitPcs} Pcs`);
      const nextRem = Math.max(0, uninspectedCap - (passedGradeAPcs + gradeBKainPcs + gradeBJahitPcs));
      resetDraftInputs();
      setInlineSavedSummary(`Tersimpan: ${parts.join(', ')} • Sisa Belum QC: ${nextRem} Pcs`);
    }
    onFeedback({ ok: res.ok, text: res.message });
  };

  const toInt = (v: string) => Math.max(0, Math.floor(Number(v) || 0));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <QcQueueSidebar
          rows={inspectableRows}
          selectedId={activeSa?.id}
          spks={spks}
          spkMotifs={spkMotifs}
          models={models}
          fabricMotifs={fabricMotifs}
          workers={workers}
          onSelect={setSelectedAssignmentId}
        />

        <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              {activeSpk ? (
                <EntityThumbnail src={activeModel?.samplePhotoUrl} alt={activeModel?.modelName ?? activeSpk.spkCode} secondarySrc={activeMotif?.photoUrl} secondaryAlt={activeMotif?.motifName} fallbackCode={activeModel?.modelCode} size="md" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-alora-navy" />
              )}
              <div>
                <h2 className="font-display text-sm font-bold text-[#14171A]">Sortir Grade A / B &amp; Permak</h2>
                {activeSpk && (
                  <p className="text-[11px] text-[#334155]">{activeSpk.spkCode} • {activeWorker?.fullName} • {activeMotif?.motifName}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-alora-navy px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-white">
                Belum Diperiksa QC: {uninspectedCap} Pcs
              </span>
              <StatusBadge label={`Permak: ${formatQty(permakBalanceMeters, 'm')}`} tone={permakBalanceMeters > 0 ? 'gold' : 'danger'} mono />
            </div>
          </div>

          {inspectableRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#334155]">
              Belum ada garapan penjahit yang siap diperiksa Final QC.
            </div>
          ) : uninspectedCap <= 0 ? (
            <div className="space-y-3 p-6 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[#14171A]">Seluruh garapan penjahit ini telah selesai diperiksa Final QC.</p>
              {inlineSavedSummary && (
                <div className="mx-auto max-w-md rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-900">{inlineSavedSummary}</div>
              )}
              {nextPendingRow && (
                <button type="button" onClick={() => setSelectedAssignmentId(nextPendingRow.assignment.id)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                  Pilih Garapan Berikutnya
                </button>
              )}
            </div>
          ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canWrite || !liveValidation?.ok) {
                if (liveValidation && !liveValidation.ok) onFeedback({ ok: false, text: liveValidation.message });
                return;
              }
              setConfirmQcOpen(true);
            }}
            className="space-y-4 p-5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-emerald-300 bg-emerald-50/40 p-3.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-emerald-950">Lolos Grade A (Pcs)</label>
                  {canWrite && uninspectedCap > 0 && (
                    <button type="button" onClick={() => patchDraft({ passedGradeAPcs: uninspectedCap })} className="rounded-lg border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-50">
                      Isi Sisa ({uninspectedCap})
                    </button>
                  )}
                </div>
                <input type="number" min={0} max={uninspectedCap} disabled={!canWrite || uninspectedCap <= 0} value={passedGradeAPcs} onChange={(e) => patchDraft({ passedGradeAPcs: toInt(e.target.value) })} className="min-h-11 w-full rounded-xl border border-emerald-300 bg-white px-3.5 py-2 font-mono text-sm font-bold tabular-nums text-[#14171A]" />
              </div>
              <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5">
                <label className="mb-1 block text-xs font-bold text-[#14171A]">Rework Jahitan (0m)</label>
                <input type="number" min={0} max={uninspectedCap} disabled={!canWrite || uninspectedCap <= 0} value={reworkSeamPcs} onChange={(e) => patchDraft({ reworkSeamPcs: toInt(e.target.value) })} className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 font-mono text-sm font-bold tabular-nums text-[#14171A]" />
              </div>
            </div>

            <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-950">Rework Ganti Panel (&gt;0m)</span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-900">Saldo: {formatQty(permakBalanceMeters, 'm')}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#334155]">Baju Ganti Panel (Pcs)</label>
                  <input type="number" min={0} max={uninspectedCap} disabled={!canWrite || uninspectedCap <= 0} value={reworkPanelPcs} onChange={(e) => patchDraft({ reworkPanelPcs: toInt(e.target.value) })} className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs font-bold tabular-nums" />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#334155]">Meter Kain Permak (m)</label>
                  <input type="number" step="0.1" min={0} disabled={!canWrite || reworkPanelPcs <= 0} value={reworkPanelPcs > 0 ? permakMetersUsed : 0} onChange={(e) => patchDraft({ permakMetersUsed: Math.max(0, Number(e.target.value) || 0) })} className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 font-mono text-xs font-bold tabular-nums disabled:opacity-50" />
                </div>
              </div>

              {panelReworkBlocked && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
                    <span>
                      {permakBalanceMeters <= 0
                        ? 'Saldo Cadangan Permak 0.00 m — alihkan ke Grade B!'
                        : permakMetersUsed <= 0
                          ? 'Isi Meter Kain Permak (>0m) atau alihkan ke Grade B.'
                          : `Melebihi saldo permak (${permakBalanceMeters} m).`}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => routePanelReworkToGradeB('kain')} className="min-h-9 rounded-lg bg-red-700 px-3 py-1 text-[11px] font-semibold text-white">
                      Ke Grade B (Cacat Kain)
                    </button>
                    <button type="button" onClick={() => routePanelReworkToGradeB('jahit')} className="min-h-9 rounded-lg border border-red-400 bg-white px-3 py-1 text-[11px] font-semibold text-red-800">
                      Ke Grade B (Cacat Jahit)
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-red-200 bg-red-50/30 p-3.5">
                <label className="mb-1 block text-xs font-bold text-red-950">Grade B — Cacat Kain</label>
                <input type="number" min={0} max={uninspectedCap} disabled={!canWrite || uninspectedCap <= 0} value={gradeBKainPcs} onChange={(e) => patchDraft({ gradeBKainPcs: toInt(e.target.value) })} className="min-h-11 w-full rounded-xl border border-red-300 bg-white px-3.5 py-2 font-mono text-sm font-bold tabular-nums text-[#14171A]" />
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50/30 p-3.5">
                <label className="mb-1 block text-xs font-bold text-red-950">Grade B — Cacat Jahit</label>
                <input type="number" min={0} max={uninspectedCap} disabled={!canWrite || uninspectedCap <= 0} value={gradeBJahitPcs} onChange={(e) => patchDraft({ gradeBJahitPcs: toInt(e.target.value) })} className="min-h-11 w-full rounded-xl border border-red-300 bg-white px-3.5 py-2 font-mono text-sm font-bold tabular-nums text-[#14171A]" />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan QC (Opsional)</label>
              <input type="text" disabled={!canWrite || uninspectedCap <= 0} value={notes} onChange={(e) => patchDraft({ notes: e.target.value })} placeholder="Catatan hasil sortir..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs" />
            </div>

            {inlineSavedSummary && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                <span>{inlineSavedSummary}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-alora-border pt-3">
              <div className="font-mono text-xs tabular-nums">
                Total Input:{' '}
                <strong className={totalActioned > uninspectedCap ? 'text-red-700' : 'text-[#14171A]'}>
                  {totalActioned} / {uninspectedCap} Pcs
                </strong>
                {liveValidation && !liveValidation.ok && totalActioned > 0 && (
                  <div className="mt-0.5 font-sans text-[11px] font-medium text-red-700">{liveValidation.message}</div>
                )}
              </div>
              {canWrite && (
                <button type="submit" disabled={!liveValidation?.ok || panelReworkBlocked} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">
                  <CheckCircle2 className="h-4 w-4" /> Simpan Hasil QC
                </button>
              )}
            </div>
          </form>
          )}
        </div>
      </div>

      <CustomerReturnQcCard canWrite={canWrite} spks={spks} customerReturns={customerReturns} fgBatches={fgBatches} onResolveCustomerReturnQc={onResolveCustomerReturnQc} onFeedback={onFeedback} />

      <QcInspectionHistoryTable qcInspections={qcInspections} spks={spks} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs} sewingAssignments={sewingAssignments} workers={workers} />

      <ConfirmDialog
        open={confirmQcOpen}
        title="Simpan Hasil Final QC?"
        description="Grade A masuk antrean Uap, sedangkan Grade B masuk antrean batch Gudang Jadi Grade B."
        details={[
          { label: 'Lolos Grade A', value: `${passedGradeAPcs} Pcs` },
          { label: 'Rework (0m / Panel)', value: `${reworkSeamPcs} Pcs / ${reworkPanelPcs} Pcs (${permakMetersUsed} m)` },
          { label: 'Grade B (Kain / Jahit)', value: `${gradeBKainPcs} Pcs / ${gradeBJahitPcs} Pcs` },
        ]}
        onConfirm={handleConfirmQc}
        onCancel={() => setConfirmQcOpen(false)}
      />
    </div>
  );
};
