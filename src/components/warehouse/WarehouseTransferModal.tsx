import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import {
  getWarehouseNameById, normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId, resolveEntityWarehouseId,
} from '../../data/seedWarehouses';
import {
  canActorAccessWarehouse, filterWarehousesForActor, resolveActorScopedDefaultWarehouseId,
} from '../../domain/warehouseAccessGuards';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import type { CreateWarehouseTransferPayload } from '../../store/storeTypes';
import { useAloraStore } from '../../store/useAloraStore';
import type { FinishedGoodsBatch, WarehouseTransferAssetKind, WarehouseTransferRecord } from '../../types';
import { formatQty } from '../../utils/formatters';
import { AloraSelect, ConfirmDialog, MarqueeTextInput, NumericInput, OverflowMarqueeText, StatusBadge } from '../shared';
import {
  buildTransferConfirmationDraft, createInitialTransferDraft, siteSupportsTransferKind,
  TRANSFER_KIND_TITLES, type TransferFormDraft, WarehouseTransferScannerBar,
} from './WarehouseTransferScannerBar';

export interface WarehouseTransferModalProps {
  open: boolean;
  assetKind: WarehouseTransferAssetKind;
  initialFromWarehouseId?: string;
  onClose: () => void;
  onNotify?: (ok: boolean, text: string) => void;
  onPrintTransfer?: (transfer: WarehouseTransferRecord) => void;
}

interface PendingConfirmation { payload: CreateWarehouseTransferPayload; summaryAsset: string; }
const INPUT_CLS = 'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none';

export const WarehouseTransferModal: React.FC<WarehouseTransferModalProps> = ({
  open, assetKind, initialFromWarehouseId, onClose, onNotify, onPrintTransfer,
}) => {
  const {
    currentUser, warehouses, fabricMotifs, fabricRolls, spks, spkMotifs, models,
    fgBatches, fgUnits, inventoryItems, createWarehouseTransfer, afterServerConfirm,
  } = useAloraStore();

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  const transferMut = useConfirmedMutation(afterServerConfirm);
  const activeSites = useMemo(() => warehouses.filter((w) => w.isActive && siteSupportsTransferKind(w, assetKind)), [warehouses, assetKind]);
  const fromSites = useMemo(() => (currentUser ? filterWarehousesForActor(currentUser, activeSites) : activeSites), [currentUser, activeSites]);
  const defaultWhId = useMemo(() => resolveDefaultWarehouseId(warehouses), [warehouses]);
  const [draft, setDraft] = useState<TransferFormDraft>(() => createInitialTransferDraft('', ''));
  const [localError, setLocalError] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const scopedDefault = resolveActorScopedDefaultWarehouseId(currentUser, activeSites, { allowAllWhenUnset: false, assetKind });
      const initFrom = initialFromWarehouseId && initialFromWarehouseId !== 'ALL' && fromSites.some((s) => s.id === initialFromWarehouseId)
        ? initialFromWarehouseId : fromSites.some((s) => s.id === scopedDefault) ? scopedDefault : (fromSites[0]?.id ?? '');
      setDraft(createInitialTransferDraft(initFrom, activeSites.find((s) => s.id !== initFrom)?.id ?? ''));
      setLocalError(null);
      setPendingConfirm(null);
      transferMut.clearSubmitError();
    }
    wasOpenRef.current = open;
  }, [open, initialFromWarehouseId, activeSites, fromSites, currentUser, assetKind, transferMut.clearSubmitError]);

  const canUseInstant = useMemo(
    () => !currentUser || !draft.toWarehouseId || canActorAccessWarehouse(currentUser, draft.toWarehouseId, warehouses),
    [currentUser, draft.toWarehouseId, warehouses],
  );
  useEffect(() => {
    if (!canUseInstant && draft.mode === 'instant') setDraft((prev) => ({ ...prev, mode: 'two_step' }));
  }, [canUseInstant, draft.mode]);

  const handleCloseSafe = () => { if (!transferMut.isSubmitting && !pendingConfirm) onClose(); };
  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleCloseSafe, locked: transferMut.isSubmitting || Boolean(pendingConfirm) });

  const motifMap = useMemo(() => new Map(fabricMotifs.map((m) => [m.id, m])), [fabricMotifs]);
  const spkMap = useMemo(() => new Map(spks.map((s) => [s.id, s])), [spks]);
  const spkMotifMap = useMemo(() => new Map(spkMotifs.map((sm) => [sm.id, sm])), [spkMotifs]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);

  const allRollsAtFrom = useMemo(() => (
    assetKind !== 'fabric_roll' || !draft.fromWarehouseId ? [] : fabricRolls.filter((r) => r.status === 'in_stock' && resolveEntityWarehouseId(r.warehouseId, warehouses) === draft.fromWarehouseId)
  ), [assetKind, draft.fromWarehouseId, fabricRolls, warehouses]);

  const rollsAtFrom = useMemo(() => {
    const q = draft.rollSearch.trim().toLowerCase();
    if (!q) return allRollsAtFrom;
    return allRollsAtFrom.filter((r) => {
      const m = motifMap.get(r.motifId);
      return `${r.qrCode} ${r.rackLocation} ${m?.motifCode ?? ''} ${m?.motifName ?? ''} ${m?.colorVariant ?? ''}`.toLowerCase().includes(q);
    });
  }, [allRollsAtFrom, draft.rollSearch, motifMap]);

  const batchesAtFrom = useMemo(
    () => (assetKind !== 'fg_batch' || !draft.fromWarehouseId ? [] : fgBatches.filter((b) => b.status === 'in_stock' && b.inStockPcs > 0 && resolveEntityWarehouseId(b.warehouseId, warehouses) === draft.fromWarehouseId)),
    [assetKind, draft.fromWarehouseId, fgBatches, warehouses],
  );
  const selectedBatch = useMemo(() => batchesAtFrom.find((b) => b.id === draft.selectedBatchId) ?? null, [batchesAtFrom, draft.selectedBatchId]);
  const selectedBatchUnits = useMemo(
    () => (selectedBatch?.trackingMode === 'per_pcs' ? fgUnits.filter((u) => u.batchId === selectedBatch.id && u.status === 'in_stock') : []),
    [selectedBatch, fgUnits],
  );
  const accessoriesAtFrom = useMemo(() => {
    if (assetKind !== 'accessory' || !draft.fromWarehouseId) return [];
    return inventoryItems.map((item) => ({ item, avail: normalizeInventoryStockByWarehouse(item, defaultWhId)[draft.fromWarehouseId] ?? 0 })).filter((e) => e.avail > 0);
  }, [assetKind, draft.fromWarehouseId, inventoryItems, defaultWhId]);
  const selectedAcc = useMemo(() => accessoriesAtFrom.find((e) => e.item.id === draft.selectedItemId) ?? null, [accessoriesAtFrom, draft.selectedItemId]);

  useEffect(() => {
    if (assetKind === 'fg_batch') {
      if (batchesAtFrom.length === 0) { if (draft.selectedBatchId) setDraft((d) => ({ ...d, selectedBatchId: '' })); }
      else if (!batchesAtFrom.some((b) => b.id === draft.selectedBatchId)) {
        const first = batchesAtFrom[0];
        setDraft((d) => ({ ...d, selectedBatchId: first.id, fgQtyPcs: first.inStockPcs, manualUnitPick: false, selectedUnitQrs: [] }));
      }
    } else if (assetKind === 'accessory') {
      if (accessoriesAtFrom.length === 0) { if (draft.selectedItemId) setDraft((d) => ({ ...d, selectedItemId: '' })); }
      else if (!accessoriesAtFrom.some((e) => e.item.id === draft.selectedItemId)) {
        setDraft((d) => ({ ...d, selectedItemId: accessoriesAtFrom[0].item.id, accessoryQty: Math.min(1, accessoriesAtFrom[0].avail) }));
      }
    }
  }, [assetKind, batchesAtFrom, draft.selectedBatchId, accessoriesAtFrom, draft.selectedItemId]);

  const patch = (next: Partial<TransferFormDraft>) => setDraft((prev) => ({ ...prev, ...next }));
  const handleChangeFrom = (nextFrom: string) => {
    const nextTo = draft.toWarehouseId === nextFrom ? activeSites.find((s) => s.id !== nextFrom)?.id ?? '' : draft.toWarehouseId;
    patch({ fromWarehouseId: nextFrom, toWarehouseId: nextTo, selectedRollIds: [], selectedBatchId: '', selectedUnitQrs: [], manualUnitPick: false, selectedItemId: '' });
    setLocalError(null);
  };
  const handleSelectFgBatchFromScan = (batch: FinishedGoodsBatch) => {
    patch({ selectedBatchId: batch.id, fgQtyPcs: batch.inStockPcs, manualUnitPick: false, selectedUnitQrs: [] });
    setLocalError(null);
  };
  const handleApplyScannedFgUnits = (batch: FinishedGoodsBatch, unitQrs: string[]) => {
    patch({ selectedBatchId: batch.id, manualUnitPick: true, selectedUnitQrs: unitQrs, fgQtyPcs: Math.max(1, Math.min(batch.inStockPcs, unitQrs.length)) });
    setLocalError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const res = buildTransferConfirmationDraft({ draft, assetKind, canUseInstant, allRollsAtFrom, selectedBatch, selectedAcc });
    if (!res.ok) return setLocalError(res.error);
    transferMut.clearSubmitError();
    setPendingConfirm({ payload: res.payload, summaryAsset: res.summaryAsset });
  };

  const handleConfirmExecute = () => {
    if (!pendingConfirm) return;
    const { payload } = pendingConfirm;
    transferMut.runConfirmedMutation({
      mutate: () => createWarehouseTransfer(payload),
      onConfirmed: (res) => { setPendingConfirm(null); onNotify?.(true, res.message); onClose(); if (res.data && onPrintTransfer) onPrintTransfer(res.data); },
      onRejected: (msg) => onNotify?.(false, msg),
    });
  };

  const busy = transferMut.isSubmitting;
  const activeError = localError ?? transferMut.submitError;
  const fromName = getWarehouseNameById(draft.fromWarehouseId, warehouses);
  const toName = getWarehouseNameById(draft.toWarehouseId, warehouses);

  return (
    <>
      {open ? (
        <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={TRANSFER_KIND_TITLES[assetKind]}>
          <div ref={dialogRef} tabIndex={-1} className="alora-modal-enter flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl">
            <div className="flex items-center justify-between gap-2 border-b border-alora-navy-light bg-alora-navy px-4 py-3.5 text-white sm:px-5">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 shrink-0 text-alora-gold-light" aria-hidden="true" />
                <div>
                  <h3 className="font-display text-sm font-semibold">{TRANSFER_KIND_TITLES[assetKind]}</h3>
                  <p className="text-xs text-[#E6DEC8]">Pindahkan stok antar lokasi gudang aktif secara tercatat.</p>
                </div>
              </div>
              <button type="button" disabled={busy} onClick={handleCloseSafe} aria-label="Tutup dialog transfer gudang" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#E6DEC8] hover:bg-white/10 hover:text-white disabled:opacity-45">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
              <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                {activeError ? <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs font-medium text-alora-danger-ink">{activeError}</div> : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="wh-trf-from" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Gudang Asal</label>
                    <AloraSelect id="wh-trf-from" aria-label="Gudang Asal" disabled={busy || fromSites.length === 0} value={draft.fromWarehouseId} onChange={(e) => handleChangeFrom(e.target.value)} className="min-w-0 w-full font-medium">
                      {fromSites.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                    </AloraSelect>
                  </div>
                  <div>
                    <label htmlFor="wh-trf-to" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Gudang Tujuan</label>
                    <AloraSelect id="wh-trf-to" aria-label="Gudang Tujuan" disabled={busy} value={draft.toWarehouseId} onChange={(e) => { patch({ toWarehouseId: e.target.value }); setLocalError(null); }} className="min-w-0 w-full font-medium">
                      {activeSites.filter((s) => s.id !== draft.fromWarehouseId).map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                    </AloraSelect>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-[#14171A]">Metode Transfer</div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label="Metode Transfer">
                    {([
                      ['two_step', '2-Tahap (Transit)', 'Stok berstatus Transit hingga dikonfirmasi diterima di gudang tujuan.'],
                      ['instant', 'Langsung Diterima', 'Stok langsung tersedia di rak gudang tujuan saat disimpan.'],
                    ] as const).map(([mVal, mTitle, mDesc]) => (
                      <button key={mVal} type="button" disabled={busy || (mVal === 'instant' && !canUseInstant)} aria-pressed={draft.mode === mVal} onClick={() => patch({ mode: mVal })} className={`min-h-11 rounded-xl border p-3 text-left text-xs disabled:cursor-not-allowed disabled:opacity-50 ${draft.mode === mVal ? 'border-alora-navy bg-alora-linen' : 'border-alora-border bg-white hover:bg-alora-linen'}`}>
                        <div className="font-bold text-[#14171A]">{mTitle}</div>
                        <div className="mt-0.5 text-[#334155]">{mDesc}</div>
                      </button>
                    ))}
                  </div>
                  {!canUseInstant ? (
                    <p className="mt-1.5 text-xs font-medium text-alora-warning-ink">Transfer langsung hanya tersedia jika Anda memiliki akses ke gudang tujuan; gunakan 2-Tahap (Transit).</p>
                  ) : null}
                </div>

                {assetKind === 'fabric_roll' ? (
                  <div className="space-y-2.5 rounded-xl border border-alora-border bg-alora-linen p-2.5 sm:p-3.5">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <label htmlFor="wh-trf-roll-search" className="text-xs font-semibold text-[#14171A]">Pilih Roll Kain di {fromName} ({draft.selectedRollIds.length} dipilih)</label>
                      <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:shrink-0 sm:items-center">
                        <button type="button" disabled={busy || rollsAtFrom.length === 0} onClick={() => patch({ selectedRollIds: rollsAtFrom.map((r) => r.id) })} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border-strong bg-white px-2 py-1 text-[0.6875rem] font-semibold text-alora-navy hover:bg-alora-stone disabled:opacity-45 sm:min-h-10 sm:px-2.5 sm:text-xs">Pilih Semua</button>
                        <button type="button" disabled={busy || draft.selectedRollIds.length === 0} onClick={() => patch({ selectedRollIds: [] })} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-lg border border-alora-border bg-white px-2 py-1 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-stone disabled:opacity-45 sm:min-h-10 sm:px-2.5 sm:text-xs">Reset</button>
                      </div>
                    </div>
                    <WarehouseTransferScannerBar assetKind="fabric_roll" fromWarehouseName={fromName} disabled={busy} allRollsAtFrom={allRollsAtFrom} allFabricRolls={fabricRolls} motifMap={motifMap} selectedRollIds={draft.selectedRollIds} onChangeSelectedRollIds={(ids) => patch({ selectedRollIds: ids })} batchesAtFrom={batchesAtFrom} selectedBatch={selectedBatch} selectedBatchUnits={selectedBatchUnits} fgUnits={fgUnits} manualUnitPick={draft.manualUnitPick} selectedUnitQrs={draft.selectedUnitQrs} onSelectFgBatch={handleSelectFgBatchFromScan} onApplyScannedFgUnits={handleApplyScannedFgUnits} />
                    <MarqueeTextInput id="wh-trf-roll-search" name="rollSearch" type="text" autoComplete="off" value={draft.rollSearch} onChange={(e) => patch({ rollSearch: e.target.value })} placeholder="Cari kode QR roll, motif, warna, atau rak..." className={INPUT_CLS} />
                    <div className="max-h-44 space-y-1.5 overflow-y-auto pr-0.5">
                      {rollsAtFrom.length === 0 ? (
                        <div className="rounded-lg border border-alora-border bg-white p-3 text-center text-xs text-[#334155]">Tidak ada roll kain tersedia di rak gudang ini.</div>
                      ) : rollsAtFrom.map((roll) => {
                        const motif = motifMap.get(roll.motifId);
                        const checked = draft.selectedRollIds.includes(roll.id);
                        return (
                          <label key={roll.id} htmlFor={`wh-trf-roll-${roll.id}`} className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border p-2.5 text-xs ${checked ? 'border-alora-navy bg-white' : 'border-alora-border bg-white/80 hover:bg-white'}`}>
                            <div className="flex min-w-0 items-center gap-2.5">
                              <input id={`wh-trf-roll-${roll.id}`} name="selectedRollIds" type="checkbox" checked={checked} onChange={() => patch({ selectedRollIds: checked ? draft.selectedRollIds.filter((id) => id !== roll.id) : [...draft.selectedRollIds, roll.id] })} className="h-4 w-4 rounded border-alora-border-strong" />
                              <div className="min-w-0">
                                <div className="alora-code-mono font-bold tracking-wide text-[#14171A]">{roll.qrCode}</div>
                                <OverflowMarqueeText
                                  text={`${motif?.motifName ?? roll.motifId} (${motif?.colorVariant ?? 'Standar'}) • Rak ${roll.rackLocation}`}
                                  className="text-[#334155]"
                                />
                              </div>
                            </div>
                            <StatusBadge label={formatQty(roll.yardInitial, 'Yd')} tone={checked ? 'navy' : 'neutral'} size="sm" />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ) : null}

                {assetKind === 'fg_batch' ? (
                  <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-3.5">
                    <WarehouseTransferScannerBar assetKind="fg_batch" fromWarehouseName={fromName} disabled={busy} allRollsAtFrom={allRollsAtFrom} allFabricRolls={fabricRolls} motifMap={motifMap} selectedRollIds={draft.selectedRollIds} onChangeSelectedRollIds={(ids) => patch({ selectedRollIds: ids })} batchesAtFrom={batchesAtFrom} selectedBatch={selectedBatch} selectedBatchUnits={selectedBatchUnits} fgUnits={fgUnits} manualUnitPick={draft.manualUnitPick} selectedUnitQrs={draft.selectedUnitQrs} onSelectFgBatch={handleSelectFgBatchFromScan} onApplyScannedFgUnits={handleApplyScannedFgUnits} />
                    <div>
                      <label htmlFor="wh-trf-fg-batch" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Pilih Batch Barang Jadi</label>
                      <AloraSelect id="wh-trf-fg-batch" aria-label="Pilih Batch Barang Jadi" searchable searchPlaceholder="Cari QR batch, SPK, model, atau motif..." disabled={busy || batchesAtFrom.length === 0} value={draft.selectedBatchId} onChange={(e) => { const next = batchesAtFrom.find((b) => b.id === e.target.value); patch({ selectedBatchId: e.target.value, fgQtyPcs: next?.inStockPcs ?? 1, manualUnitPick: false, selectedUnitQrs: [] }); }} className="min-w-0 w-full font-medium">
                        {batchesAtFrom.length === 0 ? <option value="">Tidak ada stok FG tersedia di gudang ini</option> : batchesAtFrom.map((b) => {
                          const spk = spkMap.get(b.spkId);
                          const mdl = spk ? modelMap.get(spk.modelId) : undefined;
                          const mtf = spkMotifMap.get(b.spkMotifId) ? motifMap.get(spkMotifMap.get(b.spkMotifId)!.motifId) : undefined;
                          return <option key={b.id} value={b.id}>{b.batchQr} | {mdl?.modelName ?? spk?.spkCode ?? b.spkId} {mtf ? `(${mtf.motifName})` : ''} | Grade {b.grade} | {b.inStockPcs} Pcs</option>;
                        })}
                      </AloraSelect>
                    </div>
                    {selectedBatch ? (
                      <div className="space-y-2.5">
                        <div>
                          <label htmlFor="wh-trf-fg-qty" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Jumlah Transfer (1 sampai {selectedBatch.inStockPcs} Pcs)</label>
                          <NumericInput id="wh-trf-fg-qty" name="fgQtyPcs" min={1} max={selectedBatch.inStockPcs} disabled={busy} value={draft.fgQtyPcs} onChange={(val) => { const clamped = Math.max(1, Math.min(selectedBatch.inStockPcs, Math.trunc(val || 1))); patch({ fgQtyPcs: clamped, selectedUnitQrs: draft.selectedUnitQrs.slice(0, clamped) }); }} ariaLabel="Jumlah transfer Pcs" inputClassName="rounded-xl text-xs font-semibold text-[#14171A]" />
                        </div>
                        {selectedBatch.trackingMode === 'per_pcs' && selectedBatchUnits.length > 0 ? (
                          <div className="rounded-lg border border-alora-border bg-white p-2.5 text-xs">
                            <label htmlFor="wh-trf-manual-units" className="flex cursor-pointer items-center gap-2 font-semibold text-[#14171A]">
                              <input id="wh-trf-manual-units" name="manualUnitPick" type="checkbox" checked={draft.manualUnitPick} onChange={(e) => patch({ manualUnitPick: e.target.checked, selectedUnitQrs: e.target.checked ? draft.selectedUnitQrs : [] })} className="h-4 w-4 rounded border-alora-border-strong" />
                              <span>Pilih QR polybag manual ({draft.selectedUnitQrs.length}/{draft.fgQtyPcs} dipilih)</span>
                            </label>
                            {draft.manualUnitPick ? (
                              <div className="mt-2 grid max-h-32 grid-cols-2 gap-1.5 overflow-y-auto pt-1 sm:grid-cols-3">
                                {selectedBatchUnits.map((u) => {
                                  const picked = draft.selectedUnitQrs.includes(u.unitQr);
                                  return (
                                    <label key={u.id} htmlFor={`wh-trf-unit-${u.id}`} className={`flex min-w-0 cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-xs ${picked ? 'border-alora-navy bg-alora-linen font-semibold' : 'border-alora-border'}`}>
                                      <input id={`wh-trf-unit-${u.id}`} name="fgUnitQrs" type="checkbox" checked={picked} onChange={() => patch({ selectedUnitQrs: picked ? draft.selectedUnitQrs.filter((x) => x !== u.unitQr) : draft.selectedUnitQrs.length < draft.fgQtyPcs ? [...draft.selectedUnitQrs, u.unitQr] : draft.selectedUnitQrs })} className="h-3.5 w-3.5 shrink-0" />
                                      <OverflowMarqueeText text={u.unitQr} className="alora-code-mono tracking-wide" />
                                    </label>
                                  );
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {assetKind === 'accessory' ? (
                  <div className="space-y-3 rounded-xl border border-alora-border bg-alora-linen p-3.5">
                    <div>
                      <label htmlFor="wh-trf-acc-item" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Pilih Aksesoris / Sparepart</label>
                      <AloraSelect id="wh-trf-acc-item" aria-label="Pilih Aksesoris" searchable searchPlaceholder="Cari SKU atau nama item..." disabled={busy || accessoriesAtFrom.length === 0} value={draft.selectedItemId} onChange={(e) => { const next = accessoriesAtFrom.find((x) => x.item.id === e.target.value); patch({ selectedItemId: e.target.value, accessoryQty: Math.min(1, next?.avail ?? 1) }); }} className="min-w-0 w-full font-medium">
                        {accessoriesAtFrom.length === 0 ? <option value="">Tidak ada stok tersedia di gudang ini</option> : accessoriesAtFrom.map(({ item, avail }) => (
                          <option key={item.id} value={item.id}>{item.skuCode} | {item.name} (Tersedia {formatQty(avail, item.unit)})</option>
                        ))}
                      </AloraSelect>
                    </div>
                    {selectedAcc ? (
                      <div>
                        <label htmlFor="wh-trf-acc-qty" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Jumlah Transfer (maks {formatQty(selectedAcc.avail, selectedAcc.item.unit)})</label>
                        <NumericInput id="wh-trf-acc-qty" name="accessoryQty" allowDecimal maxDecimals={2} min={0.01} max={selectedAcc.avail} disabled={busy} value={draft.accessoryQty} onChange={(v) => patch({ accessoryQty: v })} ariaLabel="Jumlah transfer aksesoris" inputClassName="rounded-xl text-xs font-semibold text-[#14171A]" />
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {assetKind !== 'accessory' ? (
                    <div>
                      <label htmlFor="wh-trf-target-rack" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Rak Tujuan di Gudang Penerima (Opsional)</label>
                      <input id="wh-trf-target-rack" name="targetRackLocation" type="text" autoComplete="off" disabled={busy} value={draft.targetRackLocation} onChange={(e) => patch({ targetRackLocation: e.target.value.toUpperCase() })} placeholder="cth: SMB-A1" className={`${INPUT_CLS} uppercase`} />
                    </div>
                  ) : null}
                  <div className={assetKind === 'accessory' ? 'sm:col-span-2' : ''}>
                    <label htmlFor="wh-trf-notes" className="mb-1.5 block text-xs font-semibold text-[#14171A]">Catatan / Keterangan Kiriman (Opsional)</label>
                    <MarqueeTextInput id="wh-trf-notes" name="transferNotes" type="text" autoComplete="off" disabled={busy} value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} placeholder="cth: Pengiriman mobil box pagi" className={INPUT_CLS} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:flex sm:flex-row sm:items-center sm:justify-end sm:px-5">
                <button type="button" disabled={busy} onClick={handleCloseSafe} className="min-h-11 sm:min-h-10 whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-4 py-2 text-xs font-semibold text-[#334155] hover:bg-alora-stone disabled:opacity-45">Batal</button>
                <button type="submit" disabled={busy || activeSites.length < 2 || fromSites.length === 0} className="inline-flex min-h-11 min-w-0 sm:min-h-10 items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-3 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45">
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-alora-gold-light" aria-hidden="true" />
                  <span>{busy ? 'Menyimpan...' : draft.mode === 'instant' ? 'Langsung Diterima' : 'Terbitkan Surat Jalan Transfer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={pendingConfirm !== null}
        title="Konfirmasi Transfer Antar Gudang?"
        description={pendingConfirm?.payload.mode === 'instant'
          ? `Stok akan langsung dipindahkan dari ${fromName} ke ${toName} tanpa tahap transit.`
          : `Surat Jalan Transfer akan diterbitkan dan stok berstatus Transit dari ${fromName} menuju ${toName}.`}
        confirmLabel={pendingConfirm?.payload.mode === 'instant' ? 'Pindahkan Langsung' : 'Terbitkan Surat Jalan'}
        details={pendingConfirm ? [
          { label: 'Gudang Asal', value: fromName },
          { label: 'Gudang Tujuan', value: toName },
          { label: 'Metode', value: pendingConfirm.payload.mode === 'instant' ? 'Langsung Diterima' : '2-Tahap (Transit)' },
          { label: 'Aset & Jumlah', value: pendingConfirm.summaryAsset },
          ...(pendingConfirm.payload.targetRackLocation ? [{ label: 'Rak Tujuan', value: pendingConfirm.payload.targetRackLocation }] : []),
          ...(pendingConfirm.payload.notes ? [{ label: 'Catatan', value: pendingConfirm.payload.notes }] : []),
        ] : undefined}
        isSubmitting={busy}
        errorMessage={transferMut.submitError}
        onConfirm={handleConfirmExecute}
        onCancel={() => { if (!busy) { transferMut.clearSubmitError(); setPendingConfirm(null); } }}
      />
    </>
  );
};
