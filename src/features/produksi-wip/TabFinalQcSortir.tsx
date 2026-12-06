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
import { ConfirmDialog, EmptyState, EntityThumbnail, NumericInput, StatusBadge, type ThermalLabelItem } from '../../components/shared';
import { CustomerReturnQcCard } from './CustomerReturnQcCard';
import { GradeBBatchPrintCard } from './GradeBBatchPrintCard';
import { QcInspectionHistoryTable, QcQueueSidebar } from './QcQueueSidebar';

export interface TabFinalQcSortirProps {
  canWrite: boolean;
  canPrintQr?: boolean;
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
  onPrintThermalLabels: (items: ThermalLabelItem[]) => void;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

const EMPTY_DRAFT = { passedGradeAPcs: 0, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, notes: '' };

export const TabFinalQcSortir: React.FC<TabFinalQcSortirProps> = ({
  canWrite, canPrintQr = true, spks, spkMotifs, models, fabricMotifs, workers,
  sewingAssignments, buttoningAssignments, qcInspections, remnantPermakStocks,
  customerReturns, fgBatches, onRecordQcInspection, onResolveCustomerReturnQc, onPrintThermalLabels, onFeedback,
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

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <QcQueueSidebar
          canWrite={canWrite}
          rows={inspectableRows}
          selectedId={activeSa?.id}
          spks={spks}
          spkMotifs={spkMotifs}
          models={models}
          fabricMotifs={fabricMotifs}
          workers={workers}
          onSelect={setSelectedAssignmentId}
        />

        {canWrite && (
        <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5">
              {activeSpk ? (
                <EntityThumbnail src={activeModel?.samplePhotoUrl} alt={activeModel?.modelName ?? activeSpk.spkCode} secondarySrc={activeMotif?.photoUrl} secondaryAlt={activeMotif?.motifName} fallbackCode={activeModel?.modelCode} size="md" />
              ) : (
                <ShieldCheck className="h-4 w-4 text-alora-navy" />
              )}
              <div>
                <h2 className="alora-type-subheading">Sortir Grade A / B &amp; Permak</h2>
                {activeSpk && (
                  <p className="alora-type-caption"><span className="font-mono font-semibold text-alora-navy">{activeSpk.spkCode}</span> • {activeWorker?.fullName} • {activeMotif?.motifName}</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-alora-navy px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
                Belum Diperiksa QC: {uninspectedCap} Pcs
              </span>
              <StatusBadge label={`Permak: ${formatQty(permakBalanceMeters, 'm')}`} tone={permakBalanceMeters > 0 ? 'gold' : 'danger'} />
            </div>
          </div>

          {inspectableRows.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Belum ada garapan penjahit yang siap diperiksa Final QC."
                description="Pilih atau bagikan garapan jahit terlebih dahulu untuk mulai sortir Grade A/B."
              />
            </div>
          ) : uninspectedCap <= 0 ? (
            <div className="space-y-3 p-6 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-alora-success-badge text-alora-success">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <p className="text-sm font-semibold text-[#14171A]">Seluruh garapan penjahit ini telah selesai diperiksa Final QC.</p>
              {inlineSavedSummary && (
                <div className="mx-auto max-w-md rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2 text-xs font-medium text-alora-success-ink">{inlineSavedSummary}</div>
              )}
              {nextPendingRow && (
                <button type="button" onClick={() => setSelectedAssignmentId(nextPendingRow.assignment.id)} className="inline-flex min-h-11 sm:min-h-10 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
                  Pilih Garapan Berikutnya
                </button>
              )}
            </div>
          ) : (
          <form
            key={draftSeq}
            onSubmit={(e) => {
              e.preventDefault();
              if (!canWrite || !liveValidation?.ok) {
                if (liveValidation && !liveValidation.ok) onFeedback({ ok: false, text: liveValidation.message });
                return;
              }
              setConfirmQcOpen(true);
            }}
            className="space-y-4 p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-alora-success-border bg-alora-success-soft p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-alora-success-ink">Lolos Grade A (Pcs)</label>
                  {canWrite && uninspectedCap > 0 && (
                    <button type="button" onClick={() => patchDraft({ passedGradeAPcs: uninspectedCap })} className="inline-flex min-h-9 sm:min-h-8 items-center rounded-lg border border-alora-success-border bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-alora-success-ink hover:bg-alora-success-soft">
                      Isi Sisa ({uninspectedCap})
                    </button>
                  )}
                </div>
                <NumericInput value={passedGradeAPcs} onChange={(v) => patchDraft({ passedGradeAPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Lolos Grade A (Pcs)" inputClassName="rounded-xl border-alora-success-border font-bold text-[#14171A]" />
              </div>
              <div className="rounded-xl border border-alora-border bg-alora-linen p-3.5">
                <label className="mb-1 block text-xs font-bold text-[#14171A]">Rework Jahitan (0m)</label>
                <NumericInput value={reworkSeamPcs} onChange={(v) => patchDraft({ reworkSeamPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Rework Jahitan (Pcs)" inputClassName="rounded-xl font-bold text-[#14171A]" />
              </div>
            </div>

            <div className="rounded-xl border border-alora-warning-border bg-alora-warning-soft p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-alora-warning-ink">Rework Ganti Panel (&gt;0m)</span>
                <span className="text-xs font-semibold tabular-nums text-alora-warning-ink">Saldo: {formatQty(permakBalanceMeters, 'm')}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">Baju Ganti Panel (Pcs)</label>
                  <NumericInput value={reworkPanelPcs} onChange={(v) => patchDraft({ reworkPanelPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Baju Ganti Panel (Pcs)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#334155]">Meter Kain Permak (m)</label>
                  <NumericInput value={reworkPanelPcs > 0 ? permakMetersUsed : 0} onChange={(v) => patchDraft({ permakMetersUsed: v })} min={0} max={permakBalanceMeters} allowDecimal step={0.1} maxDecimals={2} showStepper disabled={!canWrite || reworkPanelPcs <= 0} ariaLabel="Meter Kain Permak (m)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]" />
                </div>
              </div>

              {panelReworkBlocked && (
                <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3 text-xs text-alora-danger-ink">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-alora-danger" />
                    <span>
                      {permakBalanceMeters <= 0
                        ? 'Saldo Cadangan Permak 0.00 m — alihkan ke Grade B!'
                        : permakMetersUsed <= 0
                          ? 'Isi Meter Kain Permak (>0m) atau alihkan ke Grade B.'
                          : `Melebihi saldo permak (${permakBalanceMeters} m).`}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => routePanelReworkToGradeB('kain')} className="min-h-11 sm:min-h-10 rounded-lg bg-alora-danger px-3 py-1.5 text-xs font-semibold text-white hover:bg-alora-danger-hover">
                      Ke Grade B (Cacat Kain)
                    </button>
                    <button type="button" onClick={() => routePanelReworkToGradeB('jahit')} className="min-h-11 sm:min-h-10 rounded-lg border border-alora-danger-border bg-white px-3 py-1.5 text-xs font-semibold text-alora-danger-ink">
                      Ke Grade B (Cacat Jahit)
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
                <label className="mb-1 block text-xs font-bold text-alora-danger-ink">Grade B — Cacat Kain</label>
                <NumericInput value={gradeBKainPcs} onChange={(v) => patchDraft({ gradeBKainPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Grade B Cacat Kain (Pcs)" inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]" />
              </div>
              <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft p-3.5">
                <label className="mb-1 block text-xs font-bold text-alora-danger-ink">Grade B — Cacat Jahit</label>
                <NumericInput value={gradeBJahitPcs} onChange={(v) => patchDraft({ gradeBJahitPcs: v })} min={0} max={uninspectedCap} showStepper disabled={!canWrite || uninspectedCap <= 0} ariaLabel="Grade B Cacat Jahit (Pcs)" inputClassName="rounded-xl border-alora-danger-border font-bold text-[#14171A]" />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan QC (Opsional)</label>
              <input type="text" disabled={!canWrite || uninspectedCap <= 0} value={notes} onChange={(e) => patchDraft({ notes: e.target.value })} placeholder="Catatan hasil sortir..." className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white px-3.5 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none disabled:opacity-60" />
            </div>

            {inlineSavedSummary && (
              <div className="flex items-center gap-2 rounded-xl border border-alora-success-border bg-alora-success-soft px-3.5 py-2.5 text-xs font-medium text-alora-success-ink">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-alora-success" />
                <span>{inlineSavedSummary}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-alora-border pt-3">
              <div className="text-xs tabular-nums">
                Total Input:{' '}
                <strong className={totalActioned > uninspectedCap ? 'text-alora-danger' : 'text-[#14171A]'}>
                  {totalActioned} / {uninspectedCap} Pcs
                </strong>
                {liveValidation && !liveValidation.ok && totalActioned > 0 && (
                  <div className="mt-0.5 text-xs font-medium text-alora-danger">{liveValidation.message}</div>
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
        )}
      </div>

      <GradeBBatchPrintCard canPrintQr={canPrintQr} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} fgBatches={fgBatches} onPrintThermalLabels={onPrintThermalLabels} />

      <CustomerReturnQcCard canWrite={canWrite} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} customerReturns={customerReturns} fgBatches={fgBatches} onResolveCustomerReturnQc={onResolveCustomerReturnQc} onFeedback={onFeedback} />

      <QcInspectionHistoryTable qcInspections={qcInspections} spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs} sewingAssignments={sewingAssignments} workers={workers} />

      {canWrite && (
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
      )}
    </div>
  );
};
