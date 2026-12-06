import React, { useEffect, useMemo, useState } from 'react';
import { CircleDot } from 'lucide-react';
import type {
  ActionResult,
  ButtoningAssignment,
  ButtoningMode,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  SewingAssignment,
  SpkMotifItem,
  Worker,
} from '../../types';
import { AloraSelect, ConfirmDialog, EmptyState, EntityThumbnail, NumericInput, StatusBadge, type AloraSelectOption } from '../../components/shared';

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
  onAssignButtoning: (params: {
    spkMotifId: string;
    sewingAssignmentId?: string;
    mode: ButtoningMode;
    lubangWorkerId: string;
    pasangWorkerId: string;
    qtyPcs: number;
  }) => ActionResult<ButtoningAssignment>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const ButtoningProcessPanel: React.FC<ButtoningProcessPanelProps> = ({
  canWrite,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  sewingAssignments,
  buttoningAssignments,
  onAssignButtoning,
  onFeedback,
}) => {
  const activeButtonOps = useMemo(
    () => workers.filter((w) => w.isActive && w.workerType === 'operator_kancing'),
    [workers]
  );

  const buttonEligibleMotifs = useMemo(
    () =>
      spkMotifs.filter((sm) => {
        const spk = spks.find((s) => s.id === sm.spkId);
        return (spk?.titikKancing ?? 0) > 0;
      }),
    [spkMotifs, spks]
  );

  const [btnSpkMotifId, setBtnSpkMotifId] = useState<string>(buttonEligibleMotifs[0]?.id ?? '');
  const [btnMode, setBtnMode] = useState<ButtoningMode>('combined');
  const [lubangWorkerId, setLubangWorkerId] = useState<string>(activeButtonOps[0]?.id ?? '');
  const [pasangWorkerId, setPasangWorkerId] = useState<string>(
    activeButtonOps[1]?.id ?? activeButtonOps[0]?.id ?? ''
  );
  const [btnQtyPcs, setBtnQtyPcs] = useState<number>(10);
  const [confirmBtnOpen, setConfirmBtnOpen] = useState(false);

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
  const currentBtnSpk = currentBtnMotif
    ? spks.find((s) => s.id === currentBtnMotif.spkId)
    : undefined;
  const currentBtnModel = currentBtnSpk
    ? models.find((m) => m.id === currentBtnSpk.modelId)
    : undefined;
  const currentBtnMotifObj = currentBtnMotif
    ? fabricMotifs.find((f) => f.id === currentBtnMotif.motifId)
    : undefined;

  const availableForButtoning = useMemo(() => {
    if (!currentBtnMotif) return 0;
    const netSewn = sewingAssignments
      .filter((sa) => sa.spkMotifId === currentBtnMotif.id)
      .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);
    const alreadyBtn = buttoningAssignments
      .filter((ba) => ba.spkMotifId === currentBtnMotif.id)
      .reduce((s, ba) => s + ba.qtyPcs, 0);
    return Math.max(0, netSewn - alreadyBtn);
  }, [currentBtnMotif, sewingAssignments, buttoningAssignments]);

  const buttonMotifOptions = useMemo<AloraSelectOption[]>(
    () =>
      buttonEligibleMotifs.map((sm) => {
        const spk = spks.find((x) => x.id === sm.spkId);
        const m = fabricMotifs.find((x) => x.id === sm.motifId);
        const mdl = spk ? models.find((x) => x.id === spk.modelId) : undefined;
        return {
          value: sm.id,
          label: `${spk?.spkCode ?? ''} — ${m?.motifName ?? sm.motifId}`,
          sublabel: `${mdl?.modelName ?? ''}${m?.colorVariant ? ` • ${m.colorVariant}` : ''}`,
          badge: `${mdl?.titikKancing ?? spk?.titikKancing ?? 0} ttk`,
          thumbnailSrc: m?.photoUrl,
          thumbnailAlt: m?.motifName,
          thumbnailColorHint: m?.colorVariant,
          showThumbnail: true,
        };
      }),
    [buttonEligibleMotifs, spks, fabricMotifs, models]
  );

  if (!canWrite) return null;

  const totalTitikPreview = Math.max(0, btnQtyPcs) * (currentBtnSpk?.titikKancing ?? 0);

  const handleConfirmButtoning = () => {
    setConfirmBtnOpen(false);
    if (!currentBtnMotif) return;
    const res = onAssignButtoning({
      spkMotifId: currentBtnMotif.id,
      mode: btnMode,
      lubangWorkerId,
      pasangWorkerId: btnMode === 'combined' ? lubangWorkerId : pasangWorkerId,
      qtyPcs: btnQtyPcs,
    });
    onFeedback({ ok: res.ok, text: res.message });
  };

  const renderOperatorOptions = () =>
    activeButtonOps.length === 0 ? (
      <option value="">— Belum ada pekerja aktif (klik Master Pekerja) —</option>
    ) : (
      activeButtonOps.map((w) => (
        <option key={w.id} value={w.id}>
          {w.workerCode} — {w.fullName}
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
              if (!canWrite || !currentBtnMotif || !lubangWorkerId) return;
              if (btnMode === 'split' && !pasangWorkerId) return;
              if (btnQtyPcs <= 0 || btnQtyPcs > availableForButtoning) {
                onFeedback({
                  ok: false,
                  text: `Melebihi sisa kuota kancing (${availableForButtoning} Pcs tersedia).`,
                });
                return;
              }
              setConfirmBtnOpen(true);
            }}
            className="space-y-3.5 p-4 sm:p-5"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif</label>
              <AloraSelect
                aria-label="SPK dan Motif Proses Kancing"
                value={currentBtnMotif?.id ?? ''}
                onChange={(e) => setBtnSpkMotifId(e.target.value)}
                options={buttonMotifOptions}
                showSelectedThumbnail
                className="min-w-0 w-full font-semibold"
              />
              {currentBtnMotif ? (
                <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2">
                  <EntityThumbnail
                    src={currentBtnModel?.samplePhotoUrl}
                    alt={currentBtnModel?.modelName ?? currentBtnSpk?.spkCode ?? ''}
                    secondarySrc={currentBtnMotifObj?.photoUrl}
                    secondaryAlt={currentBtnMotifObj?.motifName}
                    fallbackCode={currentBtnModel?.modelCode ?? currentBtnMotifObj?.motifCode}
                    size="sm"
                  />
                  <div className="min-w-0 text-xs">
                    <div className="truncate font-bold text-[#14171A]">
                      {currentBtnModel?.modelName ?? currentBtnSpk?.spkCode ?? '-'}
                    </div>
                    <div className="truncate text-xs text-[#334155]">
                      <span className="font-mono">{currentBtnSpk?.spkCode}</span> •{' '}
                      {currentBtnMotifObj
                        ? `${currentBtnMotifObj.motifName} (${currentBtnMotifObj.colorVariant})`
                        : currentBtnMotif.motifId}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setBtnMode('combined')}
                className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  btnMode === 'combined'
                    ? 'border-alora-navy bg-alora-navy text-white'
                    : 'border-alora-border-strong bg-alora-linen text-[#14171A]'
                }`}
              >
                1 Operator Gabungan
              </button>
              <button
                type="button"
                onClick={() => setBtnMode('split')}
                className={`min-h-11 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  btnMode === 'split'
                    ? 'border-alora-navy bg-alora-navy text-white'
                    : 'border-alora-border-strong bg-alora-linen text-[#14171A]'
                }`}
              >
                2 Operator (Lubang &amp; Pasang)
              </button>
            </div>

            {btnMode === 'combined' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Operator Kancing</label>
                <AloraSelect
                  aria-label="Operator Kancing"
                  value={lubangWorkerId}
                  onChange={(e) => setLubangWorkerId(e.target.value)}
                  disabled={!canWrite}
                  className="min-w-0 w-full font-medium"
                >
                  {renderOperatorOptions()}
                </AloraSelect>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14171A]">Op. Lubang</label>
                  <AloraSelect
                    aria-label="Operator Lubang Kancing"
                    value={lubangWorkerId}
                    onChange={(e) => setLubangWorkerId(e.target.value)}
                    disabled={!canWrite}
                    className="min-w-0 w-full"
                  >
                    {renderOperatorOptions()}
                  </AloraSelect>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#14171A]">Op. Pasang</label>
                  <AloraSelect
                    aria-label="Operator Pasang Kancing"
                    value={pasangWorkerId}
                    onChange={(e) => setPasangWorkerId(e.target.value)}
                    disabled={!canWrite}
                    className="min-w-0 w-full"
                  >
                    {renderOperatorOptions()}
                  </AloraSelect>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Qty Baju (Pcs)</label>
                <NumericInput
                  value={btnQtyPcs}
                  onChange={setBtnQtyPcs}
                  min={1}
                  max={Math.max(1, availableForButtoning)}
                  showStepper
                  disabled={!canWrite || availableForButtoning <= 0}
                  ariaLabel="Qty Baju Kancing (Pcs)"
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
                  availableForButtoning <= 0 ||
                  btnQtyPcs <= 0 ||
                  btnQtyPcs > availableForButtoning ||
                  !lubangWorkerId ||
                  (btnMode === 'split' && !pasangWorkerId)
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
          { label: 'Mode', value: btnMode === 'combined' ? '1 Operator Gabungan' : '2 Operator (Lubang & Pasang)' },
          { label: 'Jumlah Baju', value: `${btnQtyPcs} Pcs` },
          { label: 'Total Titik', value: `${totalTitikPreview} Titik` },
        ]}
        onConfirm={handleConfirmButtoning}
        onCancel={() => setConfirmBtnOpen(false)}
      />
    </>
  );
};
