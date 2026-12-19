import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import {
  AloraSelect, type AloraSelectOption, AtelierChoiceCard, ConfirmDialog,
  getInventoryCategoryIconUri, MarqueeTextInput, NumericInput,
} from '../../components/shared';
import {
  getWarehouseNameById, normalizeInventoryStockByWarehouse, resolveDefaultWarehouseId,
} from '../../data/seedWarehouses';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import type { WarehouseTransferMode } from '../../types';
import { formatQty } from '../../utils/formatters';

export interface AccessoryWarehouseTransferModalProps {
  open: boolean;
  initialItemId?: string;
  initialFromWarehouseId?: string;
  onNotify: (ok: boolean, text: string) => void;
  onClose: () => void;
}

export const AccessoryWarehouseTransferModal: React.FC<AccessoryWarehouseTransferModalProps> = ({
  open, initialItemId, initialFromWarehouseId, onNotify, onClose,
}) => {
  const { currentUser, warehouses, inventoryItems, createWarehouseTransfer, afterServerConfirm } = useAloraStore();
  const titleId = useId();
  const modeLabelId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);

  const activeWarehouses = useMemo(
    () => warehouses.filter((w) => w.isActive && w.supportsAccessories),
    [warehouses],
  );
  const defaultWhId = useMemo(() => resolveDefaultWarehouseId(warehouses), [warehouses]);

  const [itemId, setItemId] = useState('');
  const [fromWhId, setFromWhId] = useState('');
  const [toWhId, setToWhId] = useState('');
  const [qty, setQty] = useState(1);
  const [mode, setMode] = useState<WarehouseTransferMode>('two_step');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null); clearSubmitError(); setConfirmOpen(false);
    const hasWh = (id?: string) => Boolean(id && id !== 'ALL' && activeWarehouses.some((w) => w.id === id));
    const prefFrom = hasWh(initialFromWarehouseId)
      ? initialFromWarehouseId!
      : hasWh(currentUser?.defaultWarehouseId)
        ? currentUser!.defaultWarehouseId!
        : (activeWarehouses[0]?.id ?? defaultWhId);
    const prefTo = activeWarehouses.find((w) => w.id !== prefFrom)?.id ?? '';
    const firstItem =
      (initialItemId ? inventoryItems.find((i) => i.id === initialItemId) : undefined) ??
      inventoryItems.find((i) => (normalizeInventoryStockByWarehouse(i, defaultWhId)[prefFrom] ?? 0) > 0) ??
      inventoryItems[0];
    setFromWhId(prefFrom); setToWhId(prefTo); setItemId(firstItem?.id ?? '');
    setQty(1); setMode('two_step'); setNotes('');
  }, [open, initialItemId, initialFromWarehouseId, activeWarehouses, currentUser?.defaultWarehouseId, defaultWhId, inventoryItems, clearSubmitError]);

  const selectedItem = useMemo(() => inventoryItems.find((i) => i.id === itemId) ?? null, [inventoryItems, itemId]);
  const stockMap = useMemo(
    () => (selectedItem ? normalizeInventoryStockByWarehouse(selectedItem, defaultWhId) : {}),
    [selectedItem, defaultWhId],
  );
  const availableAtFrom = fromWhId ? (stockMap[fromWhId] ?? 0) : 0;

  const itemOptions = useMemo<AloraSelectOption[]>(() => [
    { value: '', label: '-- Pilih Barang Aksesoris / Sparepart --' },
    ...inventoryItems.map((it) => {
      const avail = fromWhId ? (normalizeInventoryStockByWarehouse(it, defaultWhId)[fromWhId] ?? 0) : it.currentStock;
      return {
        value: it.id,
        label: `${it.skuCode} • ${it.name} (Di asal: ${formatQty(avail, it.unit)})`,
        thumbnailSrc: it.photoUrl || getInventoryCategoryIconUri(it.category),
        thumbnailAlt: it.name,
        thumbnailInitials: it.skuCode,
        showThumbnail: true,
      };
    }),
  ], [inventoryItems, fromWhId, defaultWhId]);

  const handleSafeClose = () => { if (!isSubmitting) onClose(); };
  useModalDialogA11y({ open, containerRef: dialogRef, onClose: handleSafeClose, locked: confirmOpen || isSubmitting });
  if (!open) return null;

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return setFormError('Pilih barang aksesoris atau sparepart terlebih dahulu.');
    if (!fromWhId || !toWhId || fromWhId === toWhId) return setFormError('Gudang asal dan gudang tujuan harus dipilih dan berbeda.');
    if (!Number.isFinite(qty) || qty <= 0) return setFormError('Jumlah transfer harus lebih dari 0.');
    if (qty > availableAtFrom) return setFormError(`Stok di ${getWarehouseNameById(fromWhId, warehouses)} tidak mencukupi (tersedia ${formatQty(availableAtFrom, selectedItem.unit)}).`);
    setFormError(null); clearSubmitError(); setConfirmOpen(true);
  };

  const handleConfirmExecute = () => {
    if (!selectedItem) return;
    runConfirmedMutation({
      mutate: () => createWarehouseTransfer({
        fromWarehouseId: fromWhId, toWarehouseId: toWhId, assetKind: 'accessory',
        mode, inventoryItemId: selectedItem.id, accessoryQty: qty, notes: notes.trim() || undefined,
      }),
      onConfirmed: (res) => { setConfirmOpen(false); onNotify(true, res.message); onClose(); },
      onRejected: (message) => { setFormError(message); onNotify(false, message); },
    });
  };
  const fromName = getWarehouseNameById(fromWhId, warehouses);
  const toName = getWarehouseNameById(toWhId, warehouses);

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <div
          ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId}
          className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-alora-gold-light" />
              <h3 id={titleId} className="font-display text-sm font-bold">Transfer Aksesoris Antar Gudang</h3>
            </div>
            <button
              type="button" disabled={isSubmitting} onClick={handleSafeClose} aria-label="Tutup modal transfer aksesoris"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white disabled:opacity-55"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleValidate} className="space-y-4 p-4 text-xs sm:p-5">
            {formError ? (
              <div role="alert" className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink">
                {formError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="acc-trf-from" className="mb-1.5 block font-semibold text-[#14171A]">Gudang Asal</label>
                <AloraSelect
                  id="acc-trf-from" value={fromWhId} className="w-full min-w-0 font-medium"
                  onChange={(e) => {
                    const nextFrom = e.target.value;
                    setFormError(null); setFromWhId(nextFrom);
                    if (nextFrom === toWhId) setToWhId(activeWarehouses.find((w) => w.id !== nextFrom)?.id ?? '');
                  }}
                >
                  {activeWarehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
                </AloraSelect>
              </div>
              <div>
                <label htmlFor="acc-trf-to" className="mb-1.5 block font-semibold text-[#14171A]">Gudang Tujuan</label>
                <AloraSelect
                  id="acc-trf-to" value={toWhId} className="w-full min-w-0 font-medium"
                  onChange={(e) => { setFormError(null); setToWhId(e.target.value); }}
                >
                  {activeWarehouses.filter((w) => w.id !== fromWhId).map((w) => (
                    <option key={w.id} value={w.id}>{w.name} ({w.code})</option>
                  ))}
                </AloraSelect>
              </div>
            </div>

            <div>
              <label htmlFor="acc-trf-item" className="mb-1.5 block font-semibold text-[#14171A]">Barang Aksesoris / Sparepart</label>
              <AloraSelect
                id="acc-trf-item" value={itemId} options={itemOptions} searchable showSelectedThumbnail
                searchPlaceholder="Cari SKU atau nama barang..." className="w-full min-w-0 font-medium"
                onChange={(e) => { setFormError(null); setItemId(e.target.value); }}
              />
              {selectedItem ? (
                <p className="mt-1.5 text-xs tabular-nums text-alora-muted">
                  Tersedia di <strong className="text-[#14171A]">{fromName}</strong>:{' '}
                  <strong className={availableAtFrom > 0 ? 'text-alora-navy' : 'text-alora-danger'}>{formatQty(availableAtFrom, selectedItem.unit)}</strong>
                  {' • '}Di {toName}: <strong>{formatQty(stockMap[toWhId] ?? 0, selectedItem.unit)}</strong>
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="acc-trf-qty" className="mb-1.5 block font-semibold text-[#14171A]">
                Jumlah Transfer ({selectedItem?.unit ?? 'unit'})
              </label>
              <NumericInput
                id="acc-trf-qty" name="accessoryTransferQty" showStepper allowDecimal maxDecimals={2}
                min={0.01} max={Math.max(0.01, availableAtFrom)}
                value={qty} onChange={(v) => { setFormError(null); setQty(v); }} ariaLabel="Jumlah transfer aksesoris"
                inputClassName="rounded-xl bg-white px-2 text-xs font-bold text-[#14171A]"
              />
            </div>

            <div>
              <div id={modeLabelId} className="mb-1.5 block font-semibold text-[#14171A]">Metode Pengiriman Antar Gudang</div>
              <div role="radiogroup" aria-labelledby={modeLabelId} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <AtelierChoiceCard mode="radio" selected={mode === 'two_step'} onSelect={() => setMode('two_step')} label="2-Tahap (Transit)" subtitle="Dalam perjalanan hingga Terima Kiriman" />
                <AtelierChoiceCard mode="radio" selected={mode === 'instant'} onSelect={() => setMode('instant')} label="Pindah Langsung" subtitle="Langsung tersedia di gudang tujuan" />
              </div>
            </div>

            <div>
              <label htmlFor="acc-trf-notes" className="mb-1.5 block font-semibold text-[#14171A]">Catatan Pengiriman (Opsional)</label>
              <MarqueeTextInput
                id="acc-trf-notes" name="accessoryTransferNotes" type="text" autoComplete="off" value={notes}
                onChange={(e) => setNotes(e.target.value)} placeholder="Contoh: Kirim kancing cadangan untuk stok cabang..."
                className="min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-white px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none"
              />
            </div>

            <div className="grid w-full grid-cols-2 gap-1.5 border-t border-alora-border pt-3.5 sm:flex sm:w-auto sm:justify-end sm:gap-2">
              <button type="button" disabled={isSubmitting} onClick={handleSafeClose} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-alora-muted hover:bg-alora-linen disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs">
                Batal
              </button>
              <button type="submit" disabled={isSubmitting || availableAtFrom <= 0} className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs">
                Lanjut Konfirmasi
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Konfirmasi Transfer Aksesoris?"
        description={
          mode === 'two_step'
            ? `Stok akan dipindahkan ke status Transit Antar Gudang dari ${fromName} menuju ${toName}.`
            : `Stok akan langsung berpindah dari ${fromName} ke ${toName} tanpa tahap transit.`
        }
        confirmLabel={mode === 'two_step' ? 'Terbitkan Transfer' : 'Pindahkan Sekarang'}
        details={selectedItem ? [
          { label: 'Barang', value: `${selectedItem.skuCode} • ${selectedItem.name}` },
          { label: 'Rute', value: `${fromName} → ${toName}` },
          { label: 'Jumlah', value: formatQty(qty, selectedItem.unit) },
          { label: 'Metode', value: mode === 'two_step' ? '2-Tahap (Transit → Terima Kiriman)' : 'Pindah Langsung' },
          ...(notes.trim() ? [{ label: 'Catatan', value: notes.trim() }] : []),
        ] : undefined}
        isSubmitting={isSubmitting} errorMessage={submitError} onConfirm={handleConfirmExecute}
        onCancel={() => { if (!isSubmitting) { clearSubmitError(); setConfirmOpen(false); } }}
      />
    </>
  );
};
