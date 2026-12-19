import React, { useId, useMemo, useRef, useState } from 'react';
import { Lock, Plus, XCircle } from 'lucide-react';
import {
  evaluateSpkCancelEligibility,
  evaluateSpkMotifEditLock,
  type SpkCancelEligibilityDataset,
} from '../../domain/spkMotifEditGuards';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import type {
  AddMotifToSpkPayload,
  CancelSpkPayload,
  DropReturnedSpkMotifPayload,
  RemoveMotifFromSpkPayload,
  UpdateSpkMotifTargetRollsPayload,
} from '../../store/storeTypes';
import type { ActionResult, FabricMotif, ProductionSpk, SpkMotifItem } from '../../types';
import {
  AloraSelect,
  ConfirmDialog,
  MarqueeTextInput,
  NumericInput,
  type AloraSelectOption,
} from '../../components/shared';
import {
  buildAvailableSpkMotifOptions,
  useSyncSpkActiveDialog,
  type OnSpkActiveDialogChange,
} from './spkActiveDialogState';
import type { MotifMetrics } from './spkMetricsHelper';
import { SpkMotifTargetRowControl, validateSpkMotifTargetInput } from './SpkMotifTargetRowControl';

export { validateSpkMotifTargetInput };

export interface SpkMotifEditHandlers {
  onAddMotifToSpk?: (payload: AddMotifToSpkPayload) => ActionResult<SpkMotifItem>;
  onUpdateSpkMotifTargetRolls?: (
    payload: UpdateSpkMotifTargetRollsPayload
  ) => ActionResult<SpkMotifItem>;
  onRemoveMotifFromSpk?: (payload: RemoveMotifFromSpkPayload) => ActionResult;
  onDropReturnedSpkMotif?: (payload: DropReturnedSpkMotifPayload) => ActionResult<SpkMotifItem>;
  onCancelSpk?: (payload: CancelSpkPayload) => ActionResult<ProductionSpk>;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
}

export interface SpkMotifEditControlsProps extends SpkMotifEditHandlers {
  spk: ProductionSpk;
  motifs: MotifMetrics[];
  fabricMotifs: FabricMotif[];
  guardDataset: SpkCancelEligibilityDataset;
  canWriteSpk: boolean;
  initialAddFormOpen?: boolean;
  initialEditingMotifId?: string | null;
  initialCancelFormOpen?: boolean;
  afterServerConfirm?: AfterServerConfirmFn;
  onActiveDialogChange?: OnSpkActiveDialogChange;
}

export const SpkMotifEditControls: React.FC<SpkMotifEditControlsProps> = ({
  spk, motifs, fabricMotifs, guardDataset, canWriteSpk,
  onAddMotifToSpk, onUpdateSpkMotifTargetRolls, onRemoveMotifFromSpk, onDropReturnedSpkMotif, onCancelSpk, onFeedback,
  initialAddFormOpen = false, initialEditingMotifId = null, initialCancelFormOpen = false,
  afterServerConfirm, onActiveDialogChange,
}) => {
  const optionalStore = useOptionalAloraStore();
  const resolvedAfterConfirm = afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const instanceId = useId();
  const addMut = useConfirmedMutation(resolvedAfterConfirm);
  const removeMut = useConfirmedMutation(resolvedAfterConfirm);
  const cancelMut = useConfirmedMutation(resolvedAfterConfirm);
  const anySubmitting = addMut.isSubmitting || removeMut.isSubmitting || cancelMut.isSubmitting;
  const [addFormOpen, setAddFormOpen] = useState(initialAddFormOpen);
  const [addFormSeq, setAddFormSeq] = useState(0);
  const addFormRef = useRef<HTMLDivElement | null>(null);
  const [selectedAddMotifId, setSelectedAddMotifId] = useState('');
  const [addTargetRolls, setAddTargetRolls] = useState(1);

  const [removeTarget, setRemoveTarget] = useState<MotifMetrics | null>(null);
  const [cancelFormOpen, setCancelFormOpen] = useState(initialCancelFormOpen);
  const [cancelSeq, setCancelSeq] = useState(0);
  const cancelFormRef = useRef<HTMLDivElement | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

  useFormRevealAndFocus({ targetRef: addFormRef, revealSeq: addFormSeq });
  useFormRevealAndFocus({ targetRef: cancelFormRef, revealSeq: cancelSeq });

  const availableMotifOptions = useMemo<AloraSelectOption[]>(
    () => buildAvailableSpkMotifOptions(fabricMotifs, guardDataset.fabricRolls, motifs),
    [fabricMotifs, guardDataset.fabricRolls, motifs]
  );

  const cancelElig = useMemo(
    () => evaluateSpkCancelEligibility(guardDataset, spk.id),
    [guardDataset, spk.id]
  );

  const hasActiveDialog =
    cancelConfirmOpen ||
    cancelMut.isSubmitting ||
    Boolean(cancelMut.submitError) ||
    removeTarget !== null ||
    removeMut.isSubmitting ||
    Boolean(removeMut.submitError);

  useSyncSpkActiveDialog(spk.id, hasActiveDialog, onActiveDialogChange);

  if (!canWriteSpk || ((spk.status === 'completed' || spk.status === 'cancelled') && !hasActiveDialog)) {
    return null;
  }

  const effectiveAddMotifId = availableMotifOptions.some((o) => o.value === selectedAddMotifId)
    ? selectedAddMotifId
    : availableMotifOptions[0]?.value ?? '';

  const handleOpenAddForm = () => {
    addMut.clearSubmitError();
    setSelectedAddMotifId(availableMotifOptions[0]?.value ?? '');
    setAddTargetRolls(1);
    setAddFormOpen(true);
    setAddFormSeq((s) => s + 1);
  };

  const handleSubmitAddMotif = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddMotifToSpk || !effectiveAddMotifId || anySubmitting) return;
    const targetRolls = Math.max(1, Math.floor(addTargetRolls));
    addMut.runConfirmedMutation({
      mutate: () => onAddMotifToSpk({ spkId: spk.id, motifId: effectiveAddMotifId, targetRolls }),
      onConfirmed: (res) => { setAddFormOpen(false); onFeedback?.({ ok: true, text: res.message }); },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  const handleConfirmRemove = () => {
    const target = removeTarget;
    if (!target || !onRemoveMotifFromSpk || anySubmitting) return;
    removeMut.runConfirmedMutation({
      mutate: () => onRemoveMotifFromSpk({ spkId: spk.id, spkMotifId: target.spkMotif.id }),
      onConfirmed: (res) => { setRemoveTarget(null); onFeedback?.({ ok: true, text: res.message }); },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  const handleRequestCancelConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (anySubmitting) return;
    if (!cancelReason.trim()) {
      setCancelError('Alasan pembatalan SPK wajib diisi.');
      return;
    }
    setCancelError(null);
    cancelMut.clearSubmitError();
    setCancelConfirmOpen(true);
  };

  const handleConfirmCancelSpk = () => {
    if (!onCancelSpk || anySubmitting) return;
    const reason = cancelReason.trim();
    cancelMut.runConfirmedMutation({
      mutate: () => onCancelSpk({ spkId: spk.id, cancelReason: reason }),
      onConfirmed: (res) => {
        setCancelConfirmOpen(false);
        setCancelFormOpen(false);
        setCancelReason('');
        setCancelError(null);
        onFeedback?.({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback?.({ ok: false, text: msg }),
    });
  };

  return (
    <div
      data-spk-edit-panel={spk.spkCode}
      className="space-y-3 rounded-xl border border-alora-border bg-alora-linen/80 p-2.5 text-xs sm:p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold text-alora-navy">
          Kelola Motif &amp; Target SPK
        </span>
        <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:gap-2">
          <button
            type="button"
            disabled={availableMotifOptions.length === 0 || !onAddMotifToSpk || anySubmitting}
            onClick={handleOpenAddForm}
            className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-navy bg-white px-2 py-1.5 text-[0.6875rem] font-semibold sm:px-3 sm:text-xs text-alora-navy hover:bg-alora-stone disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Tambah Motif
          </button>
          <button
            type="button"
            disabled={!cancelElig.canCancel || !onCancelSpk || anySubmitting}
            onClick={() => {
              setCancelError(null);
              cancelMut.clearSubmitError();
              setCancelFormOpen((prev) => !prev);
              setCancelSeq((s) => s + 1);
            }}
            className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-alora-danger-border bg-white px-2 py-1.5 text-[0.6875rem] font-semibold sm:px-3 sm:text-xs text-alora-danger hover:bg-alora-danger-soft disabled:cursor-not-allowed disabled:opacity-45"
          >
            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Batalkan SPK
          </button>
        </div>
      </div>

      {motifs.length <= 1 && (
        <p className="rounded-lg border border-alora-border bg-white px-3 py-2 text-xs text-[#334155]">
          Jika motif terakhir dihapus, SPK menjadi kosong — gunakan tombol Batalkan SPK.
        </p>
      )}

      {!cancelElig.canCancel && cancelElig.reason && (
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-alora-border bg-white px-2.5 py-1.5 text-xs text-[#334155]">
          <Lock className="h-3.5 w-3.5 shrink-0 text-alora-muted" aria-hidden="true" />
          <span>Pembatalan dikunci: {cancelElig.reason}</span>
        </div>
      )}

      {addFormOpen && availableMotifOptions.length > 0 && (
        <div ref={addFormRef} className="rounded-xl border border-alora-border-strong bg-white p-3">
          <form
            onSubmit={handleSubmitAddMotif}
            autoComplete="off"
            className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end"
          >
            <div className="md:col-span-6">
              <label htmlFor={`add-motif-select-${spk.id}-${instanceId}`} className="mb-1 block text-xs font-semibold text-[#14171A]">
                Pilih Motif Tambahan
              </label>
              <AloraSelect
                id={`add-motif-select-${spk.id}-${instanceId}`}
                aria-label="Pilih Motif Tambahan"
                disabled={addMut.isSubmitting}
                value={effectiveAddMotifId}
                onChange={(e) => { addMut.clearSubmitError(); setSelectedAddMotifId(e.target.value); }}
                options={availableMotifOptions}
                searchable
                searchPlaceholder="Cari motif tambahan..."
                showSelectedThumbnail
                className="w-full min-w-0 font-semibold"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor={`add-motif-target-${spk.id}-${instanceId}`} className="mb-1 block text-xs font-semibold text-[#14171A]">Target Roll</label>
              <NumericInput
                id={`add-motif-target-${spk.id}-${instanceId}`}
                name={`addMotifTargetRolls_${spk.id}`}
                showStepper
                min={1}
                max={99}
                disabled={addMut.isSubmitting}
                ariaLabel="Target Roll Motif Tambahan"
                value={addTargetRolls}
                onChange={(v) => { addMut.clearSubmitError(); setAddTargetRolls(v); }}
                inputClassName="rounded-xl bg-white font-bold text-[#14171A]"
              />
            </div>
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2 md:col-span-3">
              <button
                type="button"
                disabled={addMut.isSubmitting}
                onClick={() => { if (!addMut.isSubmitting) { addMut.clearSubmitError(); setAddFormOpen(false); } }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={addMut.isSubmitting}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3.5 sm:text-xs"
              >
                {addMut.isSubmitting ? 'Menyimpan...' : 'Simpan Motif'}
              </button>
            </div>
          </form>
          {addMut.submitError ? (
            <p role="alert" className="mt-2 text-xs font-medium text-alora-danger">{addMut.submitError}</p>
          ) : null}
        </div>
      )}

      {cancelFormOpen && cancelElig.canCancel && (
        <div ref={cancelFormRef} className="rounded-xl border border-alora-danger-border bg-white p-3">
          <form onSubmit={handleRequestCancelConfirm} autoComplete="off" className="space-y-2.5">
            <div>
              <label
                htmlFor={`cancel-spk-${spk.id}-${instanceId}`}
                className="mb-1 block text-xs font-semibold text-alora-danger-ink"
              >
                Alasan Pembatalan SPK
              </label>
              <MarqueeTextInput
                id={`cancel-spk-${spk.id}-${instanceId}`}
                name={`cancelSpkReason_${spk.id}`}
                type="text"
                autoComplete="off"
                disabled={cancelMut.isSubmitting}
                value={cancelReason}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  setCancelError(null);
                  cancelMut.clearSubmitError();
                }}
                placeholder="Contoh: Revisi seri model / pembatalan PO..."
                className="min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-danger focus:outline-none disabled:opacity-55"
              />
              {cancelError && (
                <p role="alert" className="mt-1 text-xs font-medium text-alora-danger">
                  {cancelError}
                </p>
              )}
            </div>
            <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-2">
              <button
                type="button"
                disabled={cancelMut.isSubmitting}
                onClick={() => {
                  if (cancelMut.isSubmitting) return;
                  setCancelFormOpen(false);
                  setCancelError(null);
                  cancelMut.clearSubmitError();
                }}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-1.5 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3 sm:text-xs"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={cancelMut.isSubmitting}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-danger px-2 py-1.5 text-[0.6875rem] font-semibold text-white hover:bg-alora-danger-hover disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-10 sm:px-3.5 sm:text-xs"
              >
                Lanjut Batalkan SPK
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="space-y-2">
        {motifs.map((m) => (
          <SpkMotifTargetRowControl
            key={m.spkMotif.id}
            spkId={spk.id}
            motif={m}
            lock={evaluateSpkMotifEditLock(guardDataset, spk.id, m.spkMotif.id)}
            canRemoveAction={Boolean(onRemoveMotifFromSpk)}
            guardDataset={guardDataset}
            onDropReturnedSpkMotif={onDropReturnedSpkMotif}
            initialEditing={initialEditingMotifId === m.spkMotif.id}
            onUpdateSpkMotifTargetRolls={onUpdateSpkMotifTargetRolls}
            onRequestRemove={(mTarget) => { if (!anySubmitting) { removeMut.clearSubmitError(); setRemoveTarget(mTarget); } }}
            onFeedback={onFeedback}
            afterServerConfirm={resolvedAfterConfirm}
          />
        ))}
      </div>

      <ConfirmDialog
        open={removeTarget !== null}
        variant="danger"
        title="Hapus Motif dari SPK?"
        description="Motif akan dihapus dari daftar target SPK ini. Tindakan ini dicatat di log audit."
        confirmLabel="Hapus Motif"
        details={removeTarget ? [
          { label: 'Kode SPK', value: spk.spkCode },
          { label: 'Motif Kain', value: `${removeTarget.motifCode} — ${removeTarget.motifLabel}` },
          { label: 'Target Roll', value: `${removeTarget.targetRolls} Roll` },
        ] : undefined}
        isSubmitting={removeMut.isSubmitting}
        errorMessage={removeMut.submitError}
        onConfirm={handleConfirmRemove}
        onCancel={() => { if (!removeMut.isSubmitting) { removeMut.clearSubmitError(); setRemoveTarget(null); } }}
      />

      <ConfirmDialog
        open={cancelConfirmOpen}
        variant="danger"
        title={`Batalkan ${spk.spkCode}?`}
        description="SPK yang dibatalkan tidak lagi muncul sebagai SPK aktif dan tidak dapat menerima scan-out kain."
        confirmLabel="Batalkan SPK"
        details={[
          { label: 'Kode SPK', value: spk.spkCode },
          { label: 'Jumlah Motif', value: `${motifs.length} Motif` },
          { label: 'Alasan Pembatalan', value: cancelReason.trim() || '-' },
        ]}
        isSubmitting={cancelMut.isSubmitting}
        errorMessage={cancelMut.submitError}
        onConfirm={handleConfirmCancelSpk}
        onCancel={() => { if (!cancelMut.isSubmitting) { cancelMut.clearSubmitError(); setCancelConfirmOpen(false); } }}
      />
    </div>
  );
};
