import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Save, SlidersHorizontal } from 'lucide-react';
import { EntityThumbnail, LogTimestampGrid, StatusBadge } from '../../components/shared';
import { parseGradeBPercentInput, validateGradeBRuleDrafts, type GradeBRuleFieldKey } from '../../domain/qcGradeBHelper';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import type {
  ActionResult, CompanySettings, FabricMotif, MasterModel, PieceRateLedgerRow,
  ProductionSpk, QcInspection, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';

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

const GRADE_B_FIELD_IDS: Record<GradeBRuleFieldKey, string> = {
  tailorFault: 'payroll-gradeb-tailor-fault',
  nonFault: 'payroll-gradeb-non-fault',
  button: 'payroll-gradeb-button',
};

interface GradeBPercentFieldProps {
  id: string; name: string; ariaLabel: string; value: string; savedFallback: number;
  invalid: boolean; disabled: boolean; onChange: (raw: string) => void;
  onBlur: () => void; onStepCommit: (next: number) => void;
}

const STEPPER_BTN_CLS =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-alora-border-strong bg-alora-linen text-base font-bold tabular-nums text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45';

const GradeBPercentField: React.FC<GradeBPercentFieldProps> = ({
  id, name, ariaLabel, value, savedFallback, invalid, disabled, onChange, onBlur, onStepCommit,
}) => {
  const parsedNow = parseGradeBPercentInput(value);
  const stepBy = (delta: 1 | -1) => {
    if (disabled) return;
    onStepCommit(Math.min(100, Math.max(0, Math.round(((parsedNow ?? savedFallback) + delta) * 100) / 100)));
  };
  return (
    <div className="flex items-stretch gap-1.5">
      <button type="button" onClick={() => stepBy(-1)} disabled={disabled || (parsedNow !== null && parsedNow <= 0)} aria-label={`Kurangi ${ariaLabel}`} className={STEPPER_BTN_CLS}>−</button>
      <input
        id={id} name={name} type="text" inputMode="decimal" autoComplete="off" spellCheck={false}
        role="spinbutton" aria-label={ariaLabel} aria-invalid={invalid || undefined}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={parsedNow ?? undefined}
        value={value} disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') { e.preventDefault(); stepBy(1); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); stepBy(-1); }
        }}
        onWheel={(e) => { if (document.activeElement === e.currentTarget) e.currentTarget.blur(); }}
        className={`min-h-11 w-full min-w-0 flex-1 rounded-xl border bg-white px-3 py-2 text-center text-xs font-bold tabular-nums text-alora-navy focus:outline-none disabled:cursor-not-allowed disabled:bg-alora-stone disabled:text-alora-passive ${
          invalid ? 'border-alora-danger focus:border-alora-danger' : 'border-alora-border-strong focus:border-alora-navy'
        }`}
      />
      <button type="button" onClick={() => stepBy(1)} disabled={disabled || (parsedNow !== null && parsedNow >= 100)} aria-label={`Tambah ${ariaLabel}`} className={STEPPER_BTN_CLS}>+</button>
    </div>
  );
};

export const PayrollGradeBAndRejectBanner: React.FC<PayrollGradeBAndRejectBannerProps> = ({
  companySettings, qcInspections, sewingAssignments, workers, spks, spkMotifs,
  models, fabricMotifs, pieceRateLedger, canEditGradeBRules,
  onSaveGradeBRules, onStartRejectDeduction, onFeedback,
}) => {
  const savedTailor = companySettings.gradeBTailorFaultReductionPct ?? 20;
  const savedNonFault = companySettings.gradeBNonFaultReductionPct ?? 0;
  const savedButton = companySettings.gradeBButtonReductionPct ?? 10;

  const [tailorDraft, setTailorDraft] = useState(() => String(savedTailor));
  const [nonFaultDraft, setNonFaultDraft] = useState(() => String(savedNonFault));
  const [buttonDraft, setButtonDraft] = useState(() => String(savedButton));
  const [invalidKeys, setInvalidKeys] = useState<GradeBRuleFieldKey[]>([]);
  const [ruleError, setRuleError] = useState<string | null>(null);
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } = useConfirmedMutation();

  useEffect(() => {
    setTailorDraft(String(savedTailor));
    setNonFaultDraft(String(savedNonFault));
    setButtonDraft(String(savedButton));
    setInvalidKeys([]);
  }, [savedTailor, savedNonFault, savedButton]);

  const uncompensatedRejects = useMemo(() => getUncompensatedRejectQcs(qcInspections), [qcInspections]);
  const saMap = useMemo(() => new Map(sewingAssignments.map((s) => [s.id, s])), [sewingAssignments]);
  const workerMap = useMemo(() => new Map(workers.map((w) => [w.id, w])), [workers]);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const smMap = useMemo(() => new Map(spkMotifs.map((m) => [m.id, m])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);

  const clearFieldError = (key: GradeBRuleFieldKey) => {
    setRuleError(null);
    clearSubmitError();
    setInvalidKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev));
  };

  const handleFieldBlur = (key: GradeBRuleFieldKey, raw: string, setDraft: (v: string) => void) => {
    const parsed = parseGradeBPercentInput(raw);
    if (parsed !== null) {
      setDraft(String(parsed));
      setInvalidKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : prev));
    } else {
      setInvalidKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
    }
  };

  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const check = validateGradeBRuleDrafts({ tailorFault: tailorDraft, nonFault: nonFaultDraft, button: buttonDraft });
    if (!check.ok) {
      setInvalidKeys(check.invalidKeys);
      setRuleError(check.message);
      if (typeof document !== 'undefined' && check.invalidKeys[0]) {
        document.getElementById(GRADE_B_FIELD_IDS[check.invalidKeys[0]])?.focus();
      }
      onFeedback({ ok: false, message: check.message });
      return;
    }
    setInvalidKeys([]);
    setRuleError(null);
    clearSubmitError();
    runConfirmedMutation({
      mutate: () => onSaveGradeBRules(check.values),
      onConfirmed: (res) => {
        setTailorDraft(String(check.values.gradeBTailorFaultReductionPct));
        setNonFaultDraft(String(check.values.gradeBNonFaultReductionPct));
        setButtonDraft(String(check.values.gradeBButtonReductionPct));
        onFeedback(res);
      },
      onRejected: (message) => {
        setRuleError(message);
        onFeedback({ ok: false, message });
      },
    });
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
              const modelRate = model
                ? worker?.workerType === 'cmt_maklon' && model.cmtRateRp > 0
                  ? model.cmtRateRp
                  : model.sewingRateRp
                : 0;
              const baseRefRate = modelRate > 0 ? modelRate : 10_000;
              const suggestedDeductionRp = -Math.round(baseRefRate * rejectPcs);
              const suggestedNote = `Potongan ganti rugi Reject ${rejectPcs} Pcs (${spkCode}${qc.rejectReasonNote ? ` — ${qc.rejectReasonNote}` : ''})`;

              return (
                <div
                  key={qc.id}
                  className="flex flex-col gap-3 rounded-xl border border-alora-danger-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2 text-xs">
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
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#14171A]">{workerName}</span>
                          <span className="font-semibold tabular-nums text-alora-navy">{spkCode}</span>
                          <StatusBadge label={`Reject ${rejectPcs} Pcs`} tone="danger" size="sm" />
                        </div>
                        <div className="mt-0.5 break-words text-[#334155]">
                          {model?.modelName ?? '-'} — {motif?.motifName ?? '-'}
                        </div>
                      </div>
                    </div>
                    <LogTimestampGrid iso={qc.inspectedAt} />
                    {qc.rejectReasonNote && (
                      <div className="break-words font-medium text-alora-danger-ink">Catatan Reject: {qc.rejectReasonNote}</div>
                    )}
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
              disabled={isSubmitting}
              className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
            >
              <Save className="h-3.5 w-3.5 text-alora-gold-light" aria-hidden="true" />
              {isSubmitting ? 'Menyimpan...' : 'Simpan Aturan Grade B'}
            </button>
          )}
        </div>

        {(ruleError || submitError) && (
          <div role="alert" data-testid="gradeb-rules-error" className="flex items-start gap-2 rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-danger" aria-hidden="true" />
            <span>{ruleError ?? submitError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-tailor-fault" className="mb-1 block text-xs font-semibold text-[#14171A]">% Pengurangan Kesalahan Penjahit</label>
            <GradeBPercentField id="payroll-gradeb-tailor-fault" name="gradeBTailorFaultReductionPct" ariaLabel="Persentase Pengurangan Grade B Kesalahan Penjahit" value={tailorDraft} savedFallback={savedTailor} invalid={invalidKeys.includes('tailorFault')} disabled={!canEditGradeBRules || isSubmitting} onChange={(raw) => { setTailorDraft(raw); clearFieldError('tailorFault'); }} onBlur={() => handleFieldBlur('tailorFault', tailorDraft, setTailorDraft)} onStepCommit={(next) => { setTailorDraft(String(next)); clearFieldError('tailorFault'); }} />
          </div>
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-non-fault" className="mb-1 block text-xs font-semibold text-[#14171A]">% Grade B Habis Bahan / Non-Penjahit</label>
            <GradeBPercentField id="payroll-gradeb-non-fault" name="gradeBNonFaultReductionPct" ariaLabel="Persentase Pengurangan Grade B Non-Penjahit" value={nonFaultDraft} savedFallback={savedNonFault} invalid={invalidKeys.includes('nonFault')} disabled={!canEditGradeBRules || isSubmitting} onChange={(raw) => { setNonFaultDraft(raw); clearFieldError('nonFault'); }} onBlur={() => handleFieldBlur('nonFault', nonFaultDraft, setNonFaultDraft)} onStepCommit={(next) => { setNonFaultDraft(String(next)); clearFieldError('nonFault'); }} />
          </div>
          <div className="rounded-xl border border-alora-border bg-alora-linen p-3">
            <label htmlFor="payroll-gradeb-button" className="mb-1 block text-xs font-semibold text-[#14171A]">% Grade B Operator Kancing</label>
            <GradeBPercentField id="payroll-gradeb-button" name="gradeBButtonReductionPct" ariaLabel="Persentase Pengurangan Grade B Operator Kancing" value={buttonDraft} savedFallback={savedButton} invalid={invalidKeys.includes('button')} disabled={!canEditGradeBRules || isSubmitting} onChange={(raw) => { setButtonDraft(raw); clearFieldError('button'); }} onBlur={() => handleFieldBlur('button', buttonDraft, setButtonDraft)} onStepCommit={(next) => { setButtonDraft(String(next)); clearFieldError('button'); }} />
          </div>
        </div>
      </form>
    </div>
  );
};
