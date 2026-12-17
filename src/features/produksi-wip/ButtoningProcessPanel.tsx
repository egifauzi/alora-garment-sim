import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CircleDot } from 'lucide-react';
import type {
  ActionResult, ButtoningAssignment, ButtoningMode, FabricMotif, MasterModel,
  PieceRateLedgerRow, ProductionSpk, QcInspection, SewingAssignment, SpkMotifItem, Worker,
} from '../../types';
import { buildButtonMotifSelectOptions } from '../../domain/buttoningFifoEngine';
import { getRemainingButtoningQuota } from '../../domain/quotaGuards';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  AloraSelect, AtelierChoiceCard, ConfirmDialog, EmptyState, EntityThumbnail,
  NumericInput, OverflowMarqueeText, StatusBadge, buildSpkMotifSwatchStack, type AloraSelectOption,
} from '../../components/shared';

export { ButtoningTrackingTable } from './ButtoningTrackingTable';

export interface ButtoningProcessPanelProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections?: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  selectedSpkMotifId?: string;
  onSelectSpkMotifId?: (spkMotifId: string) => void;
  onAssignButtoning: (params: {
    spkMotifId: string;
    sewingAssignmentId?: string;
    mode: ButtoningMode;
    lubangWorkerId: string;
    pasangWorkerId: string;
    qtyPcs: number;
  }) => ActionResult<ButtoningAssignment>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const ButtoningProcessPanel: React.FC<ButtoningProcessPanelProps> = ({
  canWrite, spks, spkMotifs, models, fabricMotifs, workers, sewingAssignments,
  buttoningAssignments, qcInspections, pieceRateLedger, selectedSpkMotifId,
  onSelectSpkMotifId, onAssignButtoning, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const activeButtonOps = useMemo(
    () => workers.filter((w) => w.isActive && w.workerType === 'operator_kancing'),
    [workers]
  );

  const buttonEligibleMotifs = useMemo(
    () =>
      spkMotifs.filter((sm) => {
        const spk = spks.find((s) => s.id === sm.spkId);
        return (spk?.titikKancing ?? 0) > 0 && spk?.status !== 'cancelled' && spk?.status !== 'completed';
      }),
    [spkMotifs, spks]
  );

  const [btnSpkMotifId, setBtnSpkMotifId] = useState<string>(() =>
    selectedSpkMotifId && buttonEligibleMotifs.some((m) => m.id === selectedSpkMotifId)
      ? selectedSpkMotifId
      : buttonEligibleMotifs[0]?.id ?? ''
  );
  const [btnMode, setBtnMode] = useState<ButtoningMode>('combined');
  const [lubangWorkerId, setLubangWorkerId] = useState<string>(activeButtonOps[0]?.id ?? '');
  const [pasangWorkerId, setPasangWorkerId] = useState<string>(
    activeButtonOps[1]?.id ?? activeButtonOps[0]?.id ?? ''
  );
  const [btnQtyPcs, setBtnQtyPcs] = useState<number>(() => {
    const initialMotif =
      (selectedSpkMotifId ? buttonEligibleMotifs.find((m) => m.id === selectedSpkMotifId) : undefined) ??
      buttonEligibleMotifs[0];
    if (!initialMotif) return 1;
    const avail = getRemainingButtoningQuota({
      spkMotifId: initialMotif.id,
      sewingAssignments,
      buttoningAssignments,
      qcInspections,
      pieceRateLedger,
    });
    return Math.max(1, avail);
  });
  const [confirmBtnOpen, setConfirmBtnOpen] = useState(false);

  const lastExternalMotifRef = useRef<string | undefined>(selectedSpkMotifId);
  useEffect(() => {
    if (
      selectedSpkMotifId &&
      selectedSpkMotifId !== lastExternalMotifRef.current &&
      buttonEligibleMotifs.some((m) => m.id === selectedSpkMotifId)
    ) {
      lastExternalMotifRef.current = selectedSpkMotifId;
      setBtnSpkMotifId(selectedSpkMotifId);
    }
  }, [selectedSpkMotifId, buttonEligibleMotifs]);

  useEffect(() => {
    if (!buttonEligibleMotifs.some((m) => m.id === btnSpkMotifId)) {
      setBtnSpkMotifId(buttonEligibleMotifs[0]?.id ?? '');
    }
  }, [buttonEligibleMotifs, btnSpkMotifId]);

  useEffect(() => {
    if (!activeButtonOps.some((w) => w.id === lubangWorkerId)) {
      setLubangWorkerId(activeButtonOps[0]?.id ?? '');
    }
  }, [activeButtonOps, lubangWorkerId]);

  useEffect(() => {
    if (!activeButtonOps.some((w) => w.id === pasangWorkerId)) {
      setPasangWorkerId(activeButtonOps[1]?.id ?? activeButtonOps[0]?.id ?? '');
    }
  }, [activeButtonOps, pasangWorkerId]);

  const currentBtnMotif = useMemo(
    () => buttonEligibleMotifs.find((m) => m.id === btnSpkMotifId) ?? buttonEligibleMotifs[0],
    [buttonEligibleMotifs, btnSpkMotifId]
  );
  const currentBtnSpk = currentBtnMotif ? spks.find((s) => s.id === currentBtnMotif.spkId) : undefined;
  const currentBtnModel = currentBtnSpk ? models.find((m) => m.id === currentBtnSpk.modelId) : undefined;
  const currentBtnMotifObj = currentBtnMotif ? fabricMotifs.find((f) => f.id === currentBtnMotif.motifId) : undefined;

  const availableForButtoning = useMemo(() => {
    if (!currentBtnMotif) return 0;
    return getRemainingButtoningQuota({
      spkMotifId: currentBtnMotif.id,
      sewingAssignments,
      buttoningAssignments,
      qcInspections,
      pieceRateLedger,
    });
  }, [currentBtnMotif, sewingAssignments, buttoningAssignments, qcInspections, pieceRateLedger]);

  const prevMotifIdRef = useRef<string | undefined>(currentBtnMotif?.id);
  const prevAvailRef = useRef<number>(availableForButtoning);
  useEffect(() => {
    if (isSubmitting) return;
    const motifChanged = prevMotifIdRef.current !== currentBtnMotif?.id;
    const becameAvailable = prevAvailRef.current === 0 && availableForButtoning > 0;
    prevMotifIdRef.current = currentBtnMotif?.id;
    prevAvailRef.current = availableForButtoning;
    if (motifChanged || becameAvailable) {
      setBtnQtyPcs(Math.max(1, availableForButtoning));
    } else if (availableForButtoning > 0) {
      setBtnQtyPcs((prev) => Math.max(1, Math.min(prev, availableForButtoning)));
    }
  }, [currentBtnMotif?.id, availableForButtoning, isSubmitting]);

  const buttonMotifOptions = useMemo<AloraSelectOption[]>(
    () => buildButtonMotifSelectOptions(buttonEligibleMotifs, spks, fabricMotifs, models),
    [buttonEligibleMotifs, spks, fabricMotifs, models]
  );

  if (!canWrite) return null;

  const totalTitikPreview = Math.max(0, btnQtyPcs) * (currentBtnSpk?.titikKancing ?? 0);

  const handleConfirmButtoning = () => {
    if (!currentBtnMotif) return;
    const submittedQty = btnQtyPcs;
    runConfirmedMutation({
      mutate: () =>
        onAssignButtoning({
          spkMotifId: currentBtnMotif.id,
          mode: btnMode,
          lubangWorkerId,
          pasangWorkerId: btnMode === 'combined' ? lubangWorkerId : pasangWorkerId,
          qtyPcs: submittedQty,
        }),
      onConfirmed: (res) => {
        setConfirmBtnOpen(false);
        const nextRemaining = Math.max(0, availableForButtoning - submittedQty);
        setBtnQtyPcs(Math.max(1, nextRemaining));
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        onFeedback({ ok: false, text: msg });
      },
    });
  };

  const renderOperatorOptions = () =>
    activeButtonOps.length === 0 ? (
      <option value="">Belum ada pekerja aktif (klik Master Pekerja)</option>
    ) : (
      activeButtonOps.map((w) => (
        <option key={w.id} value={w.id}>
          {w.workerCode} - {w.fullName}
        </option>
      ))
    );

  return (
    <>
      <div
        id="alora-buttoning-panel"
        tabIndex={-1}
        className="rounded-2xl border border-alora-border bg-white shadow-2xs focus:outline-none focus-visible:ring-2 focus-visible:ring-alora-navy lg:col-span-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <CircleDot className="h-4 w-4 text-alora-navy" />
            <h3 className="alora-type-subheading">Proses Kancing</h3>
          </div>
          {currentBtnSpk && (
            <div className="flex items-center gap-1.5">
              <StatusBadge label={`${currentBtnSpk.titikKancing} Titik`} tone="gold" />
              <span className="rounded-full bg-alora-navy px-2.5 py-0.5 text-xs font-bold tabular-nums text-white">
                Siap: {availableForButtoning} Pcs
              </span>
            </div>
          )}
        </div>

        {buttonEligibleMotifs.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title="Tidak ada SPK berkancing (>0 titik)."
              description="Model resleting atau tanpa bukaan langsung lanjut ke Final QC."
            />
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!canWrite || !currentBtnMotif || !lubangWorkerId || isSubmitting) return;
              if (btnMode === 'split' && !pasangWorkerId) return;
              if (btnQtyPcs <= 0 || btnQtyPcs > availableForButtoning) {
                onFeedback({ ok: false, text: `Melebihi sisa kuota kancing (${availableForButtoning} Pcs tersedia).` });
                return;
              }
              clearSubmitError();
              setConfirmBtnOpen(true);
            }}
            className="space-y-3.5 p-4 sm:p-5"
          >
            <div>
              <label htmlFor="btn-spk-motif" className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif</label>
              <AloraSelect
                id="btn-spk-motif"
                aria-label="SPK dan Motif Proses Kancing"
                value={currentBtnMotif?.id ?? ''}
                onChange={(e) => {
                  const nextId = e.target.value;
                  lastExternalMotifRef.current = nextId;
                  setBtnSpkMotifId(nextId);
                  onSelectSpkMotifId?.(nextId);
                }}
                options={buttonMotifOptions}
                searchable
                searchPlaceholder="Cari SPK, model, atau motif..."
                showSelectedThumbnail
                className="min-w-0 w-full font-semibold"
              />
              {currentBtnMotif ? (
                <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2">
                  <EntityThumbnail
                    src={currentBtnModel?.samplePhotoUrl}
                    alt={currentBtnModel?.modelName ?? currentBtnSpk?.spkCode ?? ''}
                    secondaryItems={currentBtnSpk ? buildSpkMotifSwatchStack({ spkId: currentBtnSpk.id, spkMotifs, fabricMotifs, activeSpkMotifId: currentBtnMotif.id }) : undefined}
                    fallbackCode={currentBtnModel?.modelCode ?? currentBtnMotifObj?.motifCode}
                    size="sm"
                  />
                  <div className="min-w-0 text-xs">
                    <OverflowMarqueeText
                      text={currentBtnModel?.modelName ?? currentBtnSpk?.spkCode ?? '-'}
                      className="font-bold text-[#14171A]"
                    />
                    <OverflowMarqueeText
                      text={`${currentBtnSpk?.spkCode ?? ''} • ${currentBtnMotifObj ? `${currentBtnMotifObj.motifName} (${currentBtnMotifObj.colorVariant})` : currentBtnMotif.motifId}`}
                      className="text-xs text-[#334155]"
                    >
                      <span className="font-mono">{currentBtnSpk?.spkCode}</span> •{' '}
                      {currentBtnMotifObj
                        ? `${currentBtnMotifObj.motifName} (${currentBtnMotifObj.colorVariant})`
                        : currentBtnMotif.motifId}
                    </OverflowMarqueeText>
                  </div>
                </div>
              ) : null}
            </div>

            <div role="radiogroup" aria-label="Skema Operator Kancing" className="alora-choice-group grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AtelierChoiceCard mode="radio" selected={btnMode === 'combined'} onSelect={() => setBtnMode('combined')} label="1 Operator Gabungan" />
              <AtelierChoiceCard mode="radio" selected={btnMode === 'split'} onSelect={() => setBtnMode('split')} label="2 Operator (Lubang & Pasang)" />
            </div>

            {btnMode === 'combined' ? (
              <div>
                <label htmlFor="btn-op-combined" className="mb-1 block text-xs font-semibold text-[#14171A]">Operator Kancing</label>
                <AloraSelect
                  id="btn-op-combined" aria-label="Operator Kancing" value={lubangWorkerId}
                  onChange={(e) => setLubangWorkerId(e.target.value)} searchable searchPlaceholder="Cari operator kancing..."
                  disabled={!canWrite} className="min-w-0 w-full font-medium"
                >
                  {renderOperatorOptions()}
                </AloraSelect>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="btn-op-lubang" className="mb-1 block text-xs font-semibold text-[#14171A]">Op. Lubang</label>
                  <AloraSelect
                    id="btn-op-lubang" aria-label="Operator Lubang Kancing" value={lubangWorkerId}
                    onChange={(e) => setLubangWorkerId(e.target.value)} searchable searchPlaceholder="Cari operator lubang..."
                    disabled={!canWrite} className="min-w-0 w-full"
                  >
                    {renderOperatorOptions()}
                  </AloraSelect>
                </div>
                <div>
                  <label htmlFor="btn-op-pasang" className="mb-1 block text-xs font-semibold text-[#14171A]">Op. Pasang</label>
                  <AloraSelect
                    id="btn-op-pasang" aria-label="Operator Pasang Kancing" value={pasangWorkerId}
                    onChange={(e) => setPasangWorkerId(e.target.value)} searchable searchPlaceholder="Cari operator pasang..."
                    disabled={!canWrite} className="min-w-0 w-full"
                  >
                    {renderOperatorOptions()}
                  </AloraSelect>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label htmlFor="btn-qty-pcs" className="text-xs font-semibold text-[#14171A]">Qty Baju (Pcs)</label>
                  {canWrite && availableForButtoning > 0 && (
                    <button
                      type="button"
                      onClick={() => setBtnQtyPcs(availableForButtoning)}
                      className="inline-flex min-h-10 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-xs font-bold tabular-nums text-alora-navy hover:bg-white"
                    >
                      Maks ({availableForButtoning})
                    </button>
                  )}
                </div>
                <NumericInput
                  id="btn-qty-pcs" name="buttoningQtyPcs" value={btnQtyPcs} onChange={setBtnQtyPcs}
                  min={1} max={Math.max(1, availableForButtoning)} showStepper
                  disabled={!canWrite || availableForButtoning <= 0} ariaLabel="Qty Baju Kancing (Pcs)"
                  inputClassName="rounded-xl font-bold text-[#14171A]"
                />
              </div>
              <div className="flex min-h-11 items-center justify-between rounded-xl border border-alora-gold/40 bg-alora-gold-muted px-3.5 py-2 text-xs tabular-nums text-alora-gold-ink">
                <span>Total:</span>
                <strong className="text-sm">{totalTitikPreview} Titik</strong>
              </div>
            </div>

            {canWrite && (
              <button
                type="submit"
                disabled={
                  isSubmitting || availableForButtoning <= 0 || btnQtyPcs <= 0 ||
                  btnQtyPcs > availableForButtoning || !lubangWorkerId || (btnMode === 'split' && !pasangWorkerId)
                }
                className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
              >
                Catat Proses Kancing
              </button>
            )}
          </form>
        )}
      </div>

      <ConfirmDialog
        open={confirmBtnOpen}
        title="Catat Masuk Proses Kancing?"
        description="Pekerjaan lubang dan pasang kancing dicatat sesuai jumlah titik model."
        details={[
          { label: 'Skema Operator', value: btnMode === 'combined' ? '1 Operator Gabungan' : '2 Operator (Lubang & Pasang)' },
          { label: 'Jumlah Baju', value: `${btnQtyPcs} Pcs` },
          { label: 'Total Titik', value: `${totalTitikPreview} Titik` },
        ]}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleConfirmButtoning}
        onCancel={() => { if (isSubmitting) return; clearSubmitError(); setConfirmBtnOpen(false); }}
      />
    </>
  );
};
