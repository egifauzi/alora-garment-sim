import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import {
  cleanDecimalQty,
  normalizeInventoryStockByWarehouse,
  resolveDefaultWarehouseId,
} from '../../data/seedWarehouses';
import { getSpkAccessoryReturnAllowance, isSpkEligibleForAccessoryMutation } from '../../domain/inventoryReturnAllowance';
import { useConfirmedMutation } from '../../hooks/useConfirmedMutation';
import { findFirstRevealableField } from '../../hooks/useFormRevealAndFocus';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';
import { useAloraStore } from '../../store/useAloraStore';
import { canViewFinancials } from '../../utils/formatters';
import { isMultiWarehouseEnabled, type InventoryAllocationTarget, type InventoryCategory, type InventoryItem, type InventoryTxType } from '../../types';
import { AddInventoryItemFields } from './AddInventoryItemFields';
import { buildInventoryModalCopy, validateInventoryModalInput } from './inventoryActionHelpers';
import { InventorySetPriceFields } from './InventorySetPriceFields';
import { InventoryTxFormFields } from './InventoryTxFormFields';

export type InventoryModalMode =
  | { kind: 'add_item' }
  | { kind: 'edit_item'; item: InventoryItem }
  | { kind: 'set_price'; item: InventoryItem }
  | { kind: 'tx'; txType: InventoryTxType; item: InventoryItem };

interface InventoryActionModalProps {
  modal: InventoryModalMode | null;
  defaultWarehouseId?: string;
  onNotify: (ok: boolean, text: string) => void;
  onClose: () => void;
}

export const InventoryActionModal: React.FC<InventoryActionModalProps> = ({
  modal, defaultWarehouseId, onNotify, onClose,
}) => {
  const {
    currentUser, companySettings, warehouses, inventoryItems, inventoryTransactions, spks, spkMotifs, fabricMotifs, models,
    storageQuota, storageQuotaExceeded,
    addInventoryItem, editInventoryItem, setInventoryItemUnitPrice, recordInventoryTransaction, afterServerConfirm,
  } = useAloraStore();
  const showFinancials = canViewFinancials(currentUser);
  const showMultiWh = isMultiWarehouseEnabled(companySettings);
  const defaultWhId = useMemo(() => resolveDefaultWarehouseId(warehouses), [warehouses]);
  const preferredWhId = useMemo(() => {
    const isValid = (id?: string) => Boolean(id && warehouses.some((w) => w.id === id && w.isActive && w.supportsAccessories));
    if (isValid(defaultWarehouseId)) return defaultWarehouseId!;
    if (isValid(currentUser?.defaultWarehouseId)) return currentUser!.defaultWarehouseId!;
    return defaultWhId;
  }, [defaultWarehouseId, currentUser?.defaultWarehouseId, warehouses, defaultWhId]);

  const activeSpks = useMemo(() => spks.filter(isSpkEligibleForAccessoryMutation), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);
  const eligibleReturnSpks = useMemo(() => {
    if (modal?.kind !== 'tx' || modal.txType !== 'return_from_spk') return [];
    return activeSpks.filter(
      (s) => getSpkAccessoryReturnAllowance(inventoryTransactions, s.id, modal.item.id).netIssuedQty > 0,
    );
  }, [modal, activeSpks, inventoryTransactions]);

  const [skuCode, setSkuCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('aksesoris');
  const [unit, setUnit] = useState('pcs');
  const [minStock, setMinStock] = useState(100);
  const [newUnitPriceRp, setNewUnitPriceRp] = useState(0);
  const [photoUrl, setPhotoUrl] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [qty, setQty] = useState(1);
  const [inUnitPriceInput, setInUnitPriceInput] = useState('');
  const [allocationTarget, setAllocationTarget] = useState<InventoryAllocationTarget>('spk');
  const [spkId, setSpkId] = useState(activeSpks[0]?.id ?? '');
  const [warehouseId, setWarehouseId] = useState(preferredWhId);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bodyScrollRef = useRef<HTMLFormElement>(null);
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
    setFormError(null); clearSubmitError(); setConfirmOpen(false);
    if (modal.kind === 'add_item') {
      setSkuCode(''); setItemName(''); setCategory('aksesoris'); setUnit('pcs');
      setMinStock(100); setNewUnitPriceRp(0); setPhotoUrl(''); setSupplierName('');
    } else if (modal.kind === 'edit_item') {
      setSkuCode(modal.item.skuCode); setItemName(modal.item.name); setCategory(modal.item.category);
      setUnit(modal.item.unit); setMinStock(modal.item.minStock);
      setNewUnitPriceRp(showFinancials ? modal.item.unitPriceRp : 0);
      setPhotoUrl(modal.item.photoUrl ?? '');
      setSupplierName(modal.item.supplierName ?? '');
    } else if (modal.kind === 'set_price') {
      setInUnitPriceInput(modal.item.unitPriceRp > 0 ? String(modal.item.unitPriceRp) : '');
      setNotes('');
    } else {
      setWarehouseId(preferredWhId);
      const stockAtPref = normalizeInventoryStockByWarehouse(modal.item, defaultWhId)[preferredWhId] ?? 0;
      setQty(modal.txType === 'opname' ? stockAtPref : 1);
      setInUnitPriceInput(''); setAllocationTarget('spk');
      setSpkId(
        modal.txType === 'return_from_spk'
          ? (eligibleReturnSpksRef.current[0]?.id ?? '')
          : (activeSpksRef.current[0]?.id ?? ''),
      );
      setNotes('');
    }
  }, [modal, showFinancials, preferredWhId, defaultWhId, clearSubmitError]);

  useEffect(() => {
    if (!modal || typeof window === 'undefined') return;
    if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    const raf = window.requestAnimationFrame(() => {
      if (dialogRef.current) {
        findFirstRevealableField(dialogRef.current)?.focus({ preventScroll: true });
      }
      if (bodyScrollRef.current) bodyScrollRef.current.scrollTop = 0;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [modal]);

  const handleSafeClose = () => { if (!isSubmitting) onClose(); };
  useModalDialogA11y({
    open: Boolean(modal && !(modal.kind === 'set_price' && !showFinancials)),
    containerRef: dialogRef,
    onClose: handleSafeClose,
    locked: confirmOpen || isSubmitting,
  });

  if (!modal || (modal.kind === 'set_price' && !showFinancials)) return null;

  const isMasterForm = modal.kind === 'add_item' || modal.kind === 'edit_item';
  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateInventoryModalInput({
      modal, skuCode, itemName, inUnitPriceInput, qty, allocationTarget, spkId,
      warehouseId, defaultWhId, warehouses, inventoryItems, inventoryTransactions, spks,
    });
    if (err) {
      setFormError(err);
      onNotify(false, err);
      bodyScrollRef.current?.scrollTo?.({ top: 0, behavior: 'smooth' });
      return;
    }
    setFormError(null); clearSubmitError(); setConfirmOpen(true);
  };

  const handleExecute = () => {
    const runMutate = (): { ok: boolean; message: string } => {
      if (modal.kind === 'add_item') {
        return addInventoryItem({
          skuCode, name: itemName, category, unit, minStock,
          unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
          photoUrl: photoUrl.trim() || undefined,
          supplierName: supplierName.trim() || undefined,
        });
      }
      if (modal.kind === 'edit_item') {
        return editInventoryItem({
          itemId: modal.item.id, skuCode, name: itemName, category, unit, minStock,
          unitPriceRp: showFinancials ? newUnitPriceRp : undefined,
          photoUrl: photoUrl.trim() ? photoUrl.trim() : null,
          supplierName: supplierName.trim(),
        });
      }
      if (modal.kind === 'set_price') {
        return setInventoryItemUnitPrice({
          itemId: modal.item.id,
          unitPriceRp: Math.round(Number(inUnitPriceInput)),
          reason: notes.trim() || undefined,
          applyToPendingOnly: modal.item.unitPriceRp <= 0,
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
        qty, unitPriceRp: parsedPrice, warehouseId, notes: notes.trim() || undefined,
      });
    };

    runConfirmedMutation({
      mutate: runMutate,
      onConfirmed: (res) => { setFormError(null); setConfirmOpen(false); onNotify(true, res.message); onClose(); },
      onRejected: (message) => { setFormError(message); onNotify(false, message); },
    });
  };

  const stockAtSelectedWh = modal.kind === 'tx'
    ? (normalizeInventoryStockByWarehouse(modal.item, defaultWhId)[warehouseId] ?? 0)
    : 0;
  const opnameDelta = modal.kind === 'tx' && modal.txType === 'opname' ? cleanDecimalQty(qty - stockAtSelectedWh) : 0;
  const { modalTitle, confirmTitle, confirmDescription, confirmDetails } = buildInventoryModalCopy({
    modal, skuCode, itemName, category, unit, minStock, photoUrl, supplierName,
    inUnitPriceInput, qty, warehouseId, notes, warehouses, currentUser,
    showWarehouse: showMultiWh,
  });

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-40 flex items-end justify-center p-0 sm:items-center sm:p-4">
        <div
          ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="inv-modal-title"
          className="alora-modal-enter flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl focus:outline-none sm:rounded-2xl"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-alora-border bg-alora-navy px-4 py-3 text-white sm:px-5">
            <h3 id="inv-modal-title" className="font-display text-sm font-bold">{modalTitle}</h3>
            <button
              type="button" disabled={isSubmitting} onClick={handleSafeClose} aria-label="Tutup dialog"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-alora-gold-muted hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form ref={bodyScrollRef} onSubmit={handleValidate} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 text-xs sm:p-5">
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
                supplierName={supplierName} onChangeSupplierName={(v) => { setFormError(null); setSupplierName(v); }}
                storageQuota={storageQuota} storageQuotaExceeded={storageQuotaExceeded}
              />
            ) : modal.kind === 'set_price' ? (
              <InventorySetPriceFields
                item={modal.item} currentUser={currentUser} warehouses={warehouses} showWarehouse={showMultiWh}
                unitPriceInput={inUnitPriceInput} onChangeUnitPriceInput={(v) => { setFormError(null); setInUnitPriceInput(v); }}
                reason={notes} onChangeReason={(v) => { setFormError(null); setNotes(v); }}
              />
            ) : (
              <InventoryTxFormFields
                txType={modal.txType} item={modal.item} activeSpks={activeSpks}
                inventoryTransactions={inventoryTransactions} modelMap={modelMap} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs}
                warehouses={warehouses} warehouseId={warehouseId}
                onChangeWarehouseId={showMultiWh ? (nextWh) => {
                  setFormError(null); setWarehouseId(nextWh);
                  if (modal.txType === 'opname') {
                    setQty(normalizeInventoryStockByWarehouse(modal.item, defaultWhId)[nextWh] ?? 0);
                  }
                } : undefined}
                qty={qty} onChangeQty={(v) => { setFormError(null); setQty(v); }}
                inUnitPriceInput={inUnitPriceInput} onChangeInUnitPriceInput={(v) => { setFormError(null); setInUnitPriceInput(v); }}
                allocationTarget={allocationTarget} onChangeAllocationTarget={(v) => { setFormError(null); setAllocationTarget(v); }}
                spkId={spkId} onChangeSpkId={(v) => { setFormError(null); setSpkId(v); }}
                notes={notes} onChangeNotes={(v) => { setFormError(null); setNotes(v); }}
                opnameDelta={opnameDelta} showFinancials={showFinancials}
              />
            )}

            <div className="grid w-full grid-cols-2 gap-1.5 border-t border-alora-border pt-3.5 sm:flex sm:w-auto sm:justify-end sm:gap-2">
              <button
                type="button" disabled={isSubmitting} onClick={handleSafeClose}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl border border-alora-border-strong bg-white px-2 py-2 text-[0.6875rem] font-semibold text-[#334155] hover:bg-alora-linen disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs"
              >
                Batal
              </button>
              <button
                type="submit" disabled={isSubmitting}
                className="inline-flex min-h-11 min-w-0 items-center justify-center whitespace-nowrap rounded-xl bg-alora-navy px-2 py-2 text-[0.6875rem] font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55 sm:min-h-10 sm:px-4 sm:text-xs"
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
        onCancel={() => { if (!isSubmitting) { clearSubmitError(); setConfirmOpen(false); } }}
      />
    </>
  );
};
