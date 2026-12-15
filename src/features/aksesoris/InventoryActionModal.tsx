import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import { findFirstRevealableField } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { canViewFinancials } from '../../utils/formatters';
import type {
  InventoryAllocationTarget,
  InventoryCategory,
  InventoryItem,
  InventoryTxType,
} from '../../types';
import { AddInventoryItemFields } from './AddInventoryItemFields';
import { InventoryTxFormFields } from './InventoryTxFormFields';

export type InventoryModalMode =
  | { kind: 'add_item' }
  | { kind: 'edit_item'; item: InventoryItem }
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
};

export const InventoryActionModal: React.FC<InventoryActionModalProps> = ({
  modal,
  onNotify,
  onClose,
}) => {
  const {
    currentUser, inventoryItems, spks, spkMotifs, fabricMotifs, models,
    storageQuota, storageQuotaExceeded,
    addInventoryItem, editInventoryItem, recordInventoryTransaction, afterServerConfirm,
  } = useAloraStore();
  const showFinancials = canViewFinancials(currentUser);

  const activeSpks = useMemo(() => spks.filter((s) => s.status !== 'cancelled'), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);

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

  useEffect(() => {
    if (activeSpks.length === 0) {
      if (spkId !== '') setSpkId('');
    } else if (!activeSpks.some((s) => s.id === spkId)) {
      setSpkId(activeSpks[0].id);
    }
  }, [activeSpks, spkId]);

  useEffect(() => {
    if (!modal) return;
    setFormError(null);
    setConfirmOpen(false);
    if (modal.kind === 'add_item') {
      setSkuCode('');
      setItemName('');
      setCategory('aksesoris');
      setUnit('pcs');
      setMinStock(100);
      setNewUnitPriceRp(0);
      setPhotoUrl('');
    } else if (modal.kind === 'edit_item') {
      setSkuCode(modal.item.skuCode);
      setItemName(modal.item.name);
      setCategory(modal.item.category);
      setUnit(modal.item.unit);
      setMinStock(modal.item.minStock);
      setNewUnitPriceRp(showFinancials ? modal.item.unitPriceRp : 0);
      setPhotoUrl(modal.item.photoUrl ?? '');
    } else {
      setQty(modal.txType === 'opname' ? modal.item.currentStock : 1);
      setInUnitPriceInput('');
      setAllocationTarget('spk');
      setSpkId(activeSpks[0]?.id ?? '');
      setNotes('');
    }
  }, [modal, activeSpks, showFinancials]);

  useEffect(() => {
    if (!modal || typeof window === 'undefined') return;
    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current) {
        findFirstRevealableField(dialogRef.current)?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [modal]);

  useEffect(() => {
    if (!modal || confirmOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, confirmOpen, onClose]);

  if (!modal) return null;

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
      if (!cleanSku && !cleanName) {
        return reportError('Kode barang dan nama barang wajib diisi.');
      }
      if (!cleanSku) {
        return reportError('Kode barang wajib diisi.');
      }
      if (!cleanName) {
        return reportError('Nama barang wajib diisi.');
      }
      const excludeId = modal.kind === 'edit_item' ? modal.item.id : undefined;
      const dup = inventoryItems.find(
        (it) => it.id !== excludeId && it.skuCode.trim().toUpperCase() === cleanSku
      );
      if (dup) {
        return reportError(`Kode SKU ${cleanSku} sudah digunakan oleh ${dup.name}.`);
      }
      setFormError(null);
      return setConfirmOpen(true);
    }
    const { txType, item } = modal;
    if (txType !== 'opname' && qty <= 0) return reportError('Jumlah mutasi harus lebih dari 0.');
    if (txType === 'opname' && qty < 0) return reportError('Stok fisik hasil hitung tidak boleh negatif.');
    if (txType === 'out' && qty > item.currentStock) {
      return reportError(`Stok tidak mencukupi (tersedia ${item.currentStock} ${item.unit}).`);
    }
    if ((txType === 'return_from_spk' || (txType === 'out' && allocationTarget === 'spk')) && !spkId) {
      return reportError('Pilih nomor SPK terlebih dahulu.');
    }
    setFormError(null);
    setConfirmOpen(true);
  };

  const handleExecute = () => {
    setConfirmOpen(false);
    if (modal.kind === 'add_item') {
      const res = addInventoryItem({
        skuCode,
        name: itemName,
        category,
        unit,
        minStock,
        unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
        photoUrl: photoUrl.trim() || undefined,
      });
      if (!res.ok) {
        reportError(res.message);
        return;
      }
      setFormError(null);
      onNotify(true, res.message);
      afterServerConfirm(onClose);
      return;
    }
    if (modal.kind === 'edit_item') {
      const res = editInventoryItem({
        itemId: modal.item.id,
        skuCode,
        name: itemName,
        category,
        unit,
        minStock,
        unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
        photoUrl: photoUrl.trim() ? photoUrl.trim() : null,
      });
      if (!res.ok) {
        reportError(res.message);
        return;
      }
      setFormError(null);
      onNotify(true, res.message);
      afterServerConfirm(onClose);
      return;
    }
    const { txType, item } = modal;
    const parsedPrice =
      showFinancials && txType === 'in' && inUnitPriceInput.trim() !== ''
        ? Math.max(0, Number(inUnitPriceInput))
        : undefined;
    const effTarget: InventoryAllocationTarget =
      txType === 'return_from_spk' ? 'spk' : txType === 'out' ? allocationTarget : 'umum';
    const res = recordInventoryTransaction({
      itemId: item.id,
      txType,
      allocationTarget: effTarget,
      spkId: effTarget === 'spk' ? spkId : undefined,
      qty,
      unitPriceRp: parsedPrice,
      notes: notes.trim() || undefined,
    });
    if (!res.ok) {
      reportError(res.message);
      return;
    }
    setFormError(null);
    onNotify(true, res.message);
    afterServerConfirm(onClose);
  };

  const opnameDelta = modal.kind === 'tx' && modal.txType === 'opname' ? qty - modal.item.currentStock : 0;
  const modalTitle =
    modal.kind === 'add_item'
      ? 'Tambah Barang Aksesoris / Sparepart'
      : modal.kind === 'edit_item'
      ? 'Edit Master Barang Aksesoris / Sparepart'
      : TX_TITLES[modal.txType];
  const confirmTitle =
    modal.kind === 'add_item'
      ? 'Simpan Barang Baru'
      : modal.kind === 'edit_item'
      ? 'Simpan Perubahan Master Barang'
      : `Konfirmasi ${TX_TITLES[modal.txType]}`;

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-modal-title"
          className="alora-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
            <h3 id="inv-modal-title" className="font-display text-sm font-bold">
              {modalTitle}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleValidate} className="space-y-4 p-4 text-xs sm:p-5">
            {formError ? (
              <div
                role="alert"
                className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3.5 py-2.5 text-xs font-medium text-alora-danger-ink"
              >
                {formError}
              </div>
            ) : null}

            {isMasterForm ? (
              <AddInventoryItemFields
                isEditMode={modal.kind === 'edit_item'}
                showFinancials={showFinancials}
                skuCode={skuCode}
                onChangeSkuCode={(v) => { setFormError(null); setSkuCode(v); }}
                itemName={itemName}
                onChangeItemName={(v) => { setFormError(null); setItemName(v); }}
                category={category}
                onChangeCategory={(v) => { setFormError(null); setCategory(v); }}
                unit={unit}
                onChangeUnit={(v) => { setFormError(null); setUnit(v); }}
                minStock={minStock}
                onChangeMinStock={(v) => { setFormError(null); setMinStock(v); }}
                unitPriceRp={newUnitPriceRp}
                onChangeUnitPriceRp={(v) => { setFormError(null); setNewUnitPriceRp(v); }}
                photoUrl={photoUrl}
                onChangePhotoUrl={(v) => { setFormError(null); setPhotoUrl(v); }}
                storageQuota={storageQuota}
                storageQuotaExceeded={storageQuotaExceeded}
              />
            ) : (
              <InventoryTxFormFields
                txType={modal.txType}
                item={modal.item}
                activeSpks={activeSpks}
                modelMap={modelMap}
                spkMotifs={spkMotifs}
                fabricMotifs={fabricMotifs}
                qty={qty}
                onChangeQty={(v) => { setFormError(null); setQty(v); }}
                inUnitPriceInput={inUnitPriceInput}
                onChangeInUnitPriceInput={(v) => { setFormError(null); setInUnitPriceInput(v); }}
                allocationTarget={allocationTarget}
                onChangeAllocationTarget={(v) => { setFormError(null); setAllocationTarget(v); }}
                spkId={spkId}
                onChangeSpkId={(v) => { setFormError(null); setSpkId(v); }}
                notes={notes}
                onChangeNotes={(v) => { setFormError(null); setNotes(v); }}
                opnameDelta={opnameDelta}
                showFinancials={showFinancials}
              />
            )}

            <div className="flex justify-end gap-2 border-t border-alora-border pt-3.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-11 sm:min-h-10 rounded-xl border border-alora-border-strong bg-white px-4 py-2 font-semibold text-[#334155] hover:bg-alora-linen"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-11 sm:min-h-10 rounded-xl bg-alora-navy px-4 py-2 font-semibold text-white hover:bg-alora-navy-light"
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
        description={
          modal.kind === 'edit_item'
            ? 'Perubahan identitas master dan foto sampel akan disimpan tanpa mengubah jumlah stok sistem.'
            : 'Perubahan akan langsung memperbarui saldo persediaan aksesoris dan riwayat mutasi.'
        }
        variant={modal.kind === 'tx' && modal.txType === 'opname' && opnameDelta < 0 ? 'danger' : 'navy'}
        details={
          isMasterForm
            ? [
                { label: 'Kode & Nama', value: `${skuCode} — ${itemName}` },
                { label: 'Kategori / Satuan', value: `${category.charAt(0).toUpperCase()}${category.slice(1)} / ${unit}` },
                { label: 'Stok Minimum', value: `${minStock} ${unit}` },
                {
                  label: 'Foto Sampel',
                  value: photoUrl.trim() ? 'Terpasang (WebP / URL)' : 'Ikon Kategori Otomatis (0 byte)',
                },
              ]
            : [
                { label: 'Barang', value: `${modal.item.skuCode} — ${modal.item.name}` },
                {
                  label: modal.txType === 'opname' ? 'Stok Fisik Baru' : 'Jumlah Mutasi',
                  value: `${qty} ${modal.item.unit}`,
                },
              ]
        }
        onConfirm={handleExecute}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};
