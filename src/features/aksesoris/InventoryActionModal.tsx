import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import { getSpkAccessoryReturnAllowance, isSpkEligibleForAccessoryMutation } from '../../domain/inventoryReturnAllowance';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { findFirstRevealableField } from '../../hooks/useFormRevealAndFocus';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import { canViewFinancials, formatRp } from '../../utils/formatters';
import type { InventoryAllocationTarget, InventoryCategory, InventoryItem, InventoryTxType } from '../../types';
import { AddInventoryItemFields } from './AddInventoryItemFields';
import { InventorySetPriceFields, InventoryTxFormFields } from './InventoryTxFormFields';

export type InventoryModalMode =
  | { kind: 'add_item' }
  | { kind: 'edit_item'; item: InventoryItem }
  | { kind: 'set_price'; item: InventoryItem }
  | { kind: 'tx'; txType: InventoryTxType; item: InventoryItem };

interface InventoryActionModalProps {
  modal: InventoryModalMode | null;
  onNotify: (ok: boolean, text: string) => void;
  onClose: () => void;
}

const TX_TITLES: Record<InventoryTxType, string> = {
  in: 'Stok Masuk Aksesoris / Sparepart',
  out: 'Pengeluaran Barang ke Produksi',
  return_from_spk: 'Pengembalian Sisa Barang dari SPK',
  opname: 'Stock Opname (Penyesuaian Fisik)',
  transfer: 'Transfer Antar Gudang',
};

export const InventoryActionModal: React.FC<InventoryActionModalProps> = ({
  modal,
  onNotify,
  onClose,
}) => {
  const {
    currentUser, inventoryItems, inventoryTransactions, spks, spkMotifs, fabricMotifs, models,
    storageQuota, storageQuotaExceeded,
    addInventoryItem, editInventoryItem, setInventoryItemUnitPrice, recordInventoryTransaction, afterServerConfirm,
  } = useAloraStore();
  const showFinancials = canViewFinancials(currentUser);

  const activeSpks = useMemo(() => spks.filter(isSpkEligibleForAccessoryMutation), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const eligibleReturnSpks = useMemo(() => {
    if (modal?.kind !== 'tx' || modal.txType !== 'return_from_spk') return [];
    return activeSpks.filter(
      (s) => getSpkAccessoryReturnAllowance(inventoryTransactions, s.id, modal.item.id).netIssuedQty > 0
    );
  }, [modal, activeSpks, inventoryTransactions]);

  const [skuCode, setSkuCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('aksesoris');
  const [unit, setUnit] = useState('pcs');
  const [minStock, setMinStock] = useState(100);
  const [newUnitPriceRp, setNewUnitPriceRp] = useState(0);
  const [photoUrl, setPhotoUrl] = useState('');
  const [qty, setQty] = useState(1);
  const [inUnitPriceInput, setInUnitPriceInput] = useState('');
  const [allocationTarget, setAllocationTarget] = useState<InventoryAllocationTarget>('spk');
  const [spkId, setSpkId] = useState(activeSpks[0]?.id ?? '');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const activeSpksRef = useRef(activeSpks);
  activeSpksRef.current = activeSpks;
  const eligibleReturnSpksRef = useRef(eligibleReturnSpks);
  eligibleReturnSpksRef.current = eligibleReturnSpks;
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);

  useEffect(() => {
    if (isSubmitting) return;
    const pool = modal?.kind === 'tx' && modal.txType === 'return_from_spk' ? eligibleReturnSpks : activeSpks;
    if (pool.length === 0) {
      if (spkId !== '') setSpkId('');
    } else if (!pool.some((s) => s.id === spkId)) {
      setSpkId(pool[0].id);
    }
  }, [modal, activeSpks, eligibleReturnSpks, spkId, isSubmitting]);

  useEffect(() => {
    if (!modal) return;
    setFormError(null);
    clearSubmitError();
    setConfirmOpen(false);
    if (modal.kind === 'add_item') {
      setSkuCode(''); setItemName(''); setCategory('aksesoris'); setUnit('pcs');
      setMinStock(100); setNewUnitPriceRp(0); setPhotoUrl('');
    } else if (modal.kind === 'edit_item') {
      setSkuCode(modal.item.skuCode); setItemName(modal.item.name); setCategory(modal.item.category);
      setUnit(modal.item.unit); setMinStock(modal.item.minStock);
      setNewUnitPriceRp(showFinancials ? modal.item.unitPriceRp : 0);
      setPhotoUrl(modal.item.photoUrl ?? '');
    } else if (modal.kind === 'set_price') {
      setInUnitPriceInput(modal.item.unitPriceRp > 0 ? String(modal.item.unitPriceRp) : '');
      setNotes('');
    } else {
      setQty(modal.txType === 'opname' ? modal.item.currentStock : 1);
      setInUnitPriceInput('');
      setAllocationTarget('spk');
      setSpkId(
        modal.txType === 'return_from_spk'
          ? (eligibleReturnSpksRef.current[0]?.id ?? '')
          : (activeSpksRef.current[0]?.id ?? '')
      );
      setNotes('');
    }
  }, [modal, showFinancials, clearSubmitError]);

  useEffect(() => {
    if (!modal || typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current) {
        findFirstRevealableField(dialogRef.current)?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [modal]);

  const handleSafeClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  useModalDialogA11y({
    open: Boolean(modal && !(modal.kind === 'set_price' && !showFinancials)),
    containerRef: dialogRef,
    onClose: handleSafeClose,
    locked: confirmOpen || isSubmitting,
  });

  if (!modal || (modal.kind === 'set_price' && !showFinancials)) return null;

  const isMasterForm = modal.kind === 'add_item' || modal.kind === 'edit_item';
  const reportError = (msg: string) => {
    setFormError(msg);
    onNotify(false, msg);
    dialogRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
  };

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (isMasterForm) {
      const cleanSku = skuCode.trim().toUpperCase();
      const cleanName = itemName.trim();
      if (!cleanSku && !cleanName) return reportError('Kode barang dan nama barang wajib diisi.');
      if (!cleanSku) return reportError('Kode barang wajib diisi.');
      if (!cleanName) return reportError('Nama barang wajib diisi.');
      const excludeId = modal.kind === 'edit_item' ? modal.item.id : undefined;
      const dup = inventoryItems.find((it) => it.id !== excludeId && it.skuCode.trim().toUpperCase() === cleanSku);
      if (dup) return reportError(`Kode SKU ${cleanSku} sudah digunakan oleh ${dup.name}.`);
      setFormError(null);
      clearSubmitError();
      return setConfirmOpen(true);
    }
    if (modal.kind === 'set_price') {
      const parsed = Number(inUnitPriceInput);
      if (!inUnitPriceInput.trim() || !Number.isFinite(parsed) || Math.round(parsed) <= 0) {
        return reportError('Masukkan harga satuan barang lebih dari Rp 0.');
      }
      setFormError(null);
      clearSubmitError();
      return setConfirmOpen(true);
    }
    const { txType, item } = modal;
    if (txType !== 'opname' && qty <= 0) return reportError('Jumlah mutasi harus lebih dari 0.');
    if (txType === 'opname' && qty < 0) return reportError('Stok fisik hasil hitung tidak boleh negatif.');
    if (txType === 'out' && qty > item.currentStock) {
      return reportError(`Stok tidak mencukupi (tersedia ${item.currentStock} ${item.unit}).`);
    }
    if ((txType === 'return_from_spk' || (txType === 'out' && allocationTarget === 'spk')) && !spkId) {
      return reportError(
        txType === 'return_from_spk'
          ? 'Belum ada SPK aktif yang memakai barang ini.'
          : 'Pilih nomor SPK terlebih dahulu.'
      );
    }
    if (txType === 'return_from_spk') {
      const targetSpk = spks.find((s) => s.id === spkId);
      if (!isSpkEligibleForAccessoryMutation(targetSpk)) {
        return reportError('Pengembalian barang hanya diizinkan untuk SPK yang masih aktif.');
      }
      const allowance = getSpkAccessoryReturnAllowance(inventoryTransactions, targetSpk.id, item.id);
      if (allowance.netIssuedQty <= 0) {
        return reportError(`Barang ${item.name} belum memiliki pemakaian aktif pada ${targetSpk.spkCode}.`);
      }
      if (qty > allowance.netIssuedQty) {
        return reportError(`Jumlah retur melebihi sisa pemakaian pada ${targetSpk.spkCode} (maksimal ${allowance.netIssuedQty} ${item.unit}).`);
      }
    }
    setFormError(null);
    clearSubmitError();
    setConfirmOpen(true);
  };

  const handleExecute = () => {
    const runMutate = (): { ok: boolean; message: string } => {
      if (modal.kind === 'add_item') {
        return addInventoryItem({
          skuCode, name: itemName, category, unit, minStock,
          unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
          photoUrl: photoUrl.trim() || undefined,
        });
      }
      if (modal.kind === 'edit_item') {
        return editInventoryItem({
          itemId: modal.item.id, skuCode, name: itemName, category, unit, minStock,
          unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
          photoUrl: photoUrl.trim() ? photoUrl.trim() : null,
        });
      }
      if (modal.kind === 'set_price') {
        return setInventoryItemUnitPrice({
          itemId: modal.item.id,
          unitPriceRp: Math.round(Number(inUnitPriceInput)),
          reason: notes.trim() || undefined,
        });
      }
      const { txType, item } = modal;
      const parsedPrice = showFinancials && txType === 'in' && inUnitPriceInput.trim() !== ''
        ? Math.max(0, Number(inUnitPriceInput))
        : undefined;
      const effTarget: InventoryAllocationTarget =
        txType === 'return_from_spk' ? 'spk' : txType === 'out' ? allocationTarget : 'umum';
      return recordInventoryTransaction({
        itemId: item.id, txType, allocationTarget: effTarget,
        spkId: effTarget === 'spk' ? spkId : undefined,
        qty, unitPriceRp: parsedPrice, notes: notes.trim() || undefined,
      });
    };

    runConfirmedMutation({
      mutate: runMutate,
      onConfirmed: (res) => {
        setFormError(null);
        setConfirmOpen(false);
        onNotify(true, res.message);
        onClose();
      },
      onRejected: (message) => {
        setFormError(message);
        onNotify(false, message);
      },
    });
  };

  const opnameDelta = modal.kind === 'tx' && modal.txType === 'opname' ? qty - modal.item.currentStock : 0;
  const modalTitle =
    modal.kind === 'add_item'
      ? 'Tambah Barang Aksesoris / Sparepart'
      : modal.kind === 'edit_item'
      ? 'Edit Master Barang Aksesoris / Sparepart'
      : modal.kind === 'set_price'
      ? 'Atur Harga Satuan Aksesoris / Sparepart'
      : TX_TITLES[modal.txType];
  const confirmTitle =
    modal.kind === 'add_item'
      ? 'Simpan Barang Baru'
      : modal.kind === 'edit_item'
      ? 'Simpan Perubahan Master Barang'
      : modal.kind === 'set_price'
      ? 'Simpan Harga Satuan Barang'
      : `Konfirmasi ${TX_TITLES[modal.txType]}`;
  const confirmDescription =
    modal.kind === 'edit_item'
      ? 'Perubahan identitas master dan foto sampel akan disimpan tanpa mengubah jumlah stok sistem.'
      : modal.kind === 'set_price'
      ? 'Harga satuan akan memperbarui nilai stok aksesoris dan melengkapi mutasi SPK yang belum memiliki harga.'
      : 'Perubahan akan langsung memperbarui saldo persediaan aksesoris dan riwayat mutasi.';

  const confirmDetails = isMasterForm
    ? [
        { label: 'Kode & Nama', value: `${skuCode} • ${itemName}` },
        { label: 'Kategori / Satuan', value: `${category.charAt(0).toUpperCase()}${category.slice(1)} / ${unit}` },
        { label: 'Stok Minimum', value: `${minStock} ${unit}` },
        { label: 'Foto Sampel', value: photoUrl.trim() ? 'Foto terkompresi terpasang' : 'Ikon Kategori Otomatis (file kosong)' },
      ]
    : modal.kind === 'set_price'
    ? [
        { label: 'Barang', value: `${modal.item.skuCode} • ${modal.item.name}` },
        { label: 'Harga Baru', value: `${formatRp(Math.round(Number(inUnitPriceInput) || 0), currentUser)} / ${modal.item.unit}` },
        ...(notes.trim() ? [{ label: 'Catatan', value: notes.trim() }] : []),
      ]
    : [
        { label: 'Barang', value: `${modal.item.skuCode} • ${modal.item.name}` },
        { label: modal.txType === 'opname' ? 'Stok Fisik Baru' : 'Jumlah Mutasi', value: `${qty} ${modal.item.unit}` },
      ];

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-modal-title"
          className="alora-modal-enter max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
            <h3 id="inv-modal-title" className="font-display text-sm font-bold">{modalTitle}</h3>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSafeClose}
              aria-label="Tutup dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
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

            {isMasterForm ? (
              <AddInventoryItemFields
                isEditMode={modal.kind === 'edit_item'} showFinancials={showFinancials}
                skuCode={skuCode} onChangeSkuCode={(v) => { setFormError(null); setSkuCode(v); }}
                itemName={itemName} onChangeItemName={(v) => { setFormError(null); setItemName(v); }}
                category={category} onChangeCategory={(v) => { setFormError(null); setCategory(v); }}
                unit={unit} onChangeUnit={(v) => { setFormError(null); setUnit(v); }}
                minStock={minStock} onChangeMinStock={(v) => { setFormError(null); setMinStock(v); }}
                unitPriceRp={newUnitPriceRp} onChangeUnitPriceRp={(v) => { setFormError(null); setNewUnitPriceRp(v); }}
                photoUrl={photoUrl} onChangePhotoUrl={(v) => { setFormError(null); setPhotoUrl(v); }}
                storageQuota={storageQuota} storageQuotaExceeded={storageQuotaExceeded}
              />
            ) : modal.kind === 'set_price' ? (
              <InventorySetPriceFields
                item={modal.item} currentUser={currentUser}
                unitPriceInput={inUnitPriceInput} onChangeUnitPriceInput={(v) => { setFormError(null); setInUnitPriceInput(v); }}
                reason={notes} onChangeReason={(v) => { setFormError(null); setNotes(v); }}
              />
            ) : (
              <InventoryTxFormFields
                txType={modal.txType} item={modal.item} activeSpks={activeSpks}
                inventoryTransactions={inventoryTransactions} modelMap={modelMap} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs}
                qty={qty} onChangeQty={(v) => { setFormError(null); setQty(v); }}
                inUnitPriceInput={inUnitPriceInput} onChangeInUnitPriceInput={(v) => { setFormError(null); setInUnitPriceInput(v); }}
                allocationTarget={allocationTarget} onChangeAllocationTarget={(v) => { setFormError(null); setAllocationTarget(v); }}
                spkId={spkId} onChangeSpkId={(v) => { setFormError(null); setSpkId(v); }}
                notes={notes} onChangeNotes={(v) => { setFormError(null); setNotes(v); }}
                opnameDelta={opnameDelta} showFinancials={showFinancials}
              />
            )}

            <div className="flex justify-end gap-2 border-t border-alora-border pt-3.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleSafeClose}
                className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-4 py-2 font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-11 sm:min-h-10 rounded-xl bg-alora-navy px-4 py-2 font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
              >
                Lanjut Konfirmasi
              </button>
            </div>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmTitle}
        description={confirmDescription}
        variant={modal.kind === 'tx' && modal.txType === 'opname' && opnameDelta < 0 ? 'danger' : 'navy'}
        details={confirmDetails}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onConfirm={handleExecute}
        onCancel={() => {
          if (isSubmitting) return;
          clearSubmitError();
          setConfirmOpen(false);
        }}
      />
    </>
  );
};
