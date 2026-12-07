import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Save, SlidersHorizontal } from 'lucide-react';
import { EntityThumbnail, NumericInput, StatusBadge } from '../../components/shared';
import type {
  ActionResult, CompanySettings, FabricMotif, MasterModel, PieceRateLedgerRow,
  ProductionSpk, QcInspection, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import { formatDateTimeSecondsWib } from '../../utils/formatters';

export interface RejectDeductionLaunchPayload {
  qc: QcInspection;
  workerId: string;
  workerName: string;
  spkCode: string;
  suggestedDeductionRp: number;
  suggestedNote: string;
}

export interface PayrollGradeBAndRejectBannerProps {
  companySettings: CompanySettings;
  qcInspections: QcInspection[];
  sewingAssignments: SewingAssignment[];
  workers: Worker[];
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  pieceRateLedger: PieceRateLedgerRow[];
  canEditGradeBRules: boolean;
  onSaveGradeBRules: (
    patch: Pick<CompanySettings, 'gradeBTailorFaultReductionPct' | 'gradeBNonFaultReductionPct' | 'gradeBButtonReductionPct'>
  ) => ActionResult;
  onStartRejectDeduction: (payload: RejectDeductionLaunchPayload) => void;
  onFeedback: (res: ActionResult<unknown>) => void;
}

export function getUncompensatedRejectQcs(qcInspections: readonly QcInspection[]): QcInspection[] {
  return qcInspections.filter((q) => (q.rejectTailorPcs ?? 0) > 0 && !q.rejectCompensatedLedgerRowId);
}

export const PayrollGradeBAndRejectBanner: React.FC<PayrollGradeBAndRejectBannerProps> = ({
  companySettings, qcInspections, sewingAssignments, workers, spks, spkMotifs,
  models, fabricMotifs, pieceRateLedger, canEditGradeBRules,
  onSaveGradeBRules, onStartRejectDeduction, onFeedback,
}) => {
  const [tailorFaultPct, setTailorFaultPct] = useState(companySettings.gradeBTailorFaultReductionPct ?? 20);
  const [nonFaultPct, setNonFaultPct] = useState(companySettings.gradeBNonFaultReductionPct ?? 0);
  const [buttonPct, setButtonPct] = useState(companySettings.gradeBButtonReductionPct ?? 10);

  useEffect(() => {
    setTailorFaultPct(companySettings.gradeBTailorFaultReductionPct ?? 20);
    setNonFaultPct(companySettings.gradeBNonFaultReductionPct ?? 0);
    setButtonPct(companySettings.gradeBButtonReductionPct ?? 10);
  }, [
    companySettings.gradeBTailorFaultReductionPct,
    companySettings.gradeBNonFaultReductionPct,
    companySettings.gradeBButtonReductionPct,
  ]);

  const uncompensatedRejects = useMemo(() => getUncompensatedRejectQcs(qcInspections), [qcInspections]);
  const saMap = useMemo(() => new Map(sewingAssignments.map((s) => [s.id, s])), [sewingAssignments]);
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const smMap = useMemo(() => new Map(spkMotifs.map((m) => [m.id, m])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    onFeedback(
      onSaveGradeBRules({
        gradeBTailorFaultReductionPct: tailorFaultPct,
        gradeBNonFaultReductionPct: nonFaultPct,
        gradeBButtonReductionPct: buttonPct,
      })
    );
  };

  return (
    <div className="space-y-4">
      {uncompensatedRejects.length > 0 && (
        <section
          aria-label="Pengingat Potongan Ganti Rugi Barang Reject"
          className="space-y-3 rounded-2xl border border-alora-danger-border bg-alora-danger-soft/80 p-4 shadow-2xs sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-alora-danger" aria-hidden="true" />
              <h2 className="alora-type-subheading text-alora-danger-ink">
                Pengingat Potongan Ganti Rugi Barang Reject
              </h2>
            </div>
            <StatusBadge label={`${uncompensatedRejects.length} Reject Menunggu Potongan`} tone="danger" />
          </div>
          <p className="text-xs text-alora-danger-ink">
            Barang Reject (Tanggung Jawab Penjahit) tercatat upah jahit Rp 0 dan tidak masuk stok jual. Catat potongan ganti rugi langsung pada slip upah penjahit terkait.
          </p>

          <div className="space-y-2.5">
            {uncompensatedRejects.map((qc) => {
              const sa = saMap.get(qc.sewingAssignmentId);
              const worker = sa ? workerMap.get(sa.workerId) : undefined;
              const spk = spkMap.get(qc.spkId);
              const sm = smMap.get(qc.spkMotifId);
              const model = spk ? modelMap.get(spk.modelId) : undefined;
              const motif = sm ? motifMap.get(sm.motifId) : undefined;
              const rejectPcs = qc.rejectTailorPcs ?? 0;
              const spkCode = spk?.spkCode ?? qc.spkId;
              const workerName = worker?.fullName ?? sa?.workerId ?? 'Penjahit';
              const hasUnpaidRow = sa
                ? pieceRateLedger.some((r) => r.workerId === sa.workerId && r.status === 'unpaid')
                : false;
              const baseRefRate = model?.sewingRateRp && model.sewingRateRp > 0 ? model.sewingRateRp : 10_000;
              const suggestedDeductionRp = -Math.round(baseRefRate * rejectPcs);
              const suggestedNote = `Potongan ganti rugi Reject ${rejectPcs} Pcs (${spkCode}${qc.rejectReasonNote ? ` — ${qc.rejectReasonNote}` : ''})`;

              return (
                <div
                  key={qc.id}
                  className="flex flex-col gap-3 rounded-xl border border-alora-danger-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <EntityThumbnail
                      src={model?.samplePhotoUrl}
                      fallbackSrc={motif?.photoUrl}
                      secondarySrc={model?.samplePhotoUrl ? motif?.photoUrl : undefined}
                      secondaryAlt={motif?.motifName}
                      alt={model?.modelName ?? spkCode}
                      fallbackCode={model?.modelCode ?? motif?.motifCode}
                      size="sm"
                    />
                    <div className="min-w-0 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[#14171A]">{workerName}</span>
                        <span className="font-semibold tabular-nums text-alora-navy">{spkCode}</span>
                        <StatusBadge label={`Reject ${rejectPcs} Pcs`} tone="danger" size="sm" />
                      </div>
                      <div className="mt-0.5 text-[#334155]">
                        {model?.modelName ?? '-'} — {motif?.motifName ?? '-'} •{' '}
                        <span className="tabular-nums">{formatDateTimeSecondsWib(qc.inspectedAt)}</span>
                      </div>
                      {qc.rejectReasonNote && (
                        <div className="mt-0.5 font-medium text-alora-danger-ink">Catatan Reject: {qc.rejectReasonNote}</div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!hasUnpaidRow && <span className="text-xs text-[#526071]">Belum ada baris belum lunas</span>}
                    <button
                      type="button"
                      disabled={!sa}
                      onClick={() => sa && onStartRejectDeduction({ qc, workerId: sa.workerId, workerName, spkCode, suggestedDeductionRp, suggestedNote })}
                      className="inline-flex min-h-11 sm:min-h-10 items-center justify-center rounded-xl bg-alora-danger px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-danger-hover disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Catat Potongan di Slip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <form onSubmit={handleSaveRules} className="space-y-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-alora-navy" aria-hidden="true" />
            <div>
              <h2 className="alora-type-subheading">Aturan Penyesuaian Otomatis Grade B</h2>
              <p className="alora-type-caption mt-0.5">
                Grade B akibat habis bahan / kain permak habis adalah penyesuaian harga obral, bukan hukuman penjahit. Potongan penjahit hanya otomatis untuk kesalahan penjahit.
              </p>
            </div>
          </div>
          {canEditGradeBRules && (
            <button
              type="submit"
              className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              <Save className="h-3.5 w-3.5 text-alora-gold-light" aria-hidden="true" />
              Simpan Aturan Grade B
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-tailor-fault" className="mb-1 block text-xs font-semibold text-[#14171A]">% Pengurangan Kesalahan Penjahit</label>
            <NumericInput id="payroll-gradeb-tailor-fault" name="gradeBTailorFaultReductionPct" value={tailorFaultPct} onChange={setTailorFaultPct} min={0} max={100} showStepper disabled={!canEditGradeBRules} ariaLabel="Persentase Pengurangan Grade B Kesalahan Penjahit" inputClassName="rounded-xl text-xs font-bold" />
          </div>
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-non-fault" className="mb-1 block text-xs font-semibold text-[#14171A]">% Grade B Habis Bahan / Non-Penjahit</label>
            <NumericInput id="payroll-gradeb-non-fault" name="gradeBNonFaultReductionPct" value={nonFaultPct} onChange={setNonFaultPct} min={0} max={100} showStepper disabled={!canEditGradeBRules} ariaLabel="Persentase Pengurangan Grade B Non-Penjahit" inputClassName="rounded-xl text-xs font-bold" />
          </div>
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-button" className="mb-1 block text-xs font-semibold text-[#14171A]">% Grade B Operator Kancing</label>
            <NumericInput id="payroll-gradeb-button" name="gradeBButtonReductionPct" value={buttonPct} onChange={setButtonPct} min={0} max={100} showStepper disabled={!canEditGradeBRules} ariaLabel="Persentase Pengurangan Grade B Operator Kancing" inputClassName="rounded-xl text-xs font-bold" />
          </div>
        </div>
      </form>
    </div>
  );
};
