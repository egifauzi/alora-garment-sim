import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { ConfirmDialog } from '../../components/shared';
import { useAloraStore } from '../../store/useAloraStore';
import type {
  InventoryAllocationTarget,
  InventoryCategory,
  InventoryItem,
  InventoryTxType,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import { AddInventoryItemFields } from './AddInventoryItemFields';

export type InventoryModalMode =
  | { kind: 'add_item' }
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

const INPUT_CLS =
  'min-h-11 sm:min-h-10 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-2 text-xs text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none';

export const InventoryActionModal: React.FC<InventoryActionModalProps> = ({
  modal,
  onNotify,
  onClose,
}) => {
  const { spks, models, addInventoryItem, recordInventoryTransaction } = useAloraStore();

  const activeSpks = useMemo(() => spks.filter((s) => s.status !== 'cancelled'), [spks]);
  const modelMap = useMemo(() => new Map(models.map((m) => [m.id, m])), [models]);

  const [skuCode, setSkuCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('aksesoris');
  const [unit, setUnit] = useState('pcs');
  const [minStock, setMinStock] = useState(100);
  const [newUnitPriceRp, setNewUnitPriceRp] = useState(0);

  const [qty, setQty] = useState(1);
  const [inUnitPriceInput, setInUnitPriceInput] = useState('');
  const [allocationTarget, setAllocationTarget] = useState<InventoryAllocationTarget>('spk');
  const [spkId, setSpkId] = useState(activeSpks[0]?.id ?? '');
  const [notes, setNotes] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (activeSpks.length === 0) {
      if (spkId !== '') setSpkId('');
    } else if (!activeSpks.some((s) => s.id === spkId)) {
      setSpkId(activeSpks[0].id);
    }
  }, [activeSpks, spkId]);

  useEffect(() => {
    if (!modal) return;
    setConfirmOpen(false);
    if (modal.kind === 'add_item') {
      setSkuCode('');
      setItemName('');
      setCategory('aksesoris');
      setUnit('pcs');
      setMinStock(100);
      setNewUnitPriceRp(0);
    } else {
      setQty(modal.txType === 'opname' ? modal.item.currentStock : 1);
      setInUnitPriceInput('');
      setAllocationTarget('spk');
      setSpkId(activeSpks[0]?.id ?? '');
      setNotes('');
    }
  }, [modal, activeSpks]);

  if (!modal) return null;

  const handleValidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (modal.kind === 'add_item') {
      if (!skuCode.trim() || !itemName.trim()) {
        return onNotify(false, 'Kode barang dan nama barang wajib diisi.');
      }
      return setConfirmOpen(true);
    }

    const { txType, item } = modal;
    if (txType !== 'opname' && qty <= 0) return onNotify(false, 'Jumlah mutasi harus lebih dari 0.');
    if (txType === 'opname' && qty < 0) return onNotify(false, 'Stok fisik hasil hitung tidak boleh negatif.');
    if (txType === 'out' && qty > item.currentStock) {
      return onNotify(false, `Stok tidak mencukupi (tersedia ${item.currentStock} ${item.unit}).`);
    }
    if (
      (txType === 'return_from_spk' ||
        (txType === 'out' && allocationTarget === 'spk')) &&
      !spkId
    ) {
      return onNotify(false, 'Pilih nomor SPK terlebih dahulu.');
    }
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
        unitPriceRp: newUnitPriceRp,
      });
      onNotify(res.ok, res.message);
      if (res.ok) onClose();
      return;
    }

    const { txType, item } = modal;
    const parsedPrice =
      txType === 'in' && inUnitPriceInput.trim() !== ''
        ? Math.max(0, Number(inUnitPriceInput))
        : undefined;
    const effTarget: InventoryAllocationTarget =
      txType === 'return_from_spk'
        ? 'spk'
        : txType === 'out'
        ? allocationTarget
        : 'umum';

    const res = recordInventoryTransaction({
      itemId: item.id,
      txType,
      allocationTarget: effTarget,
      spkId: effTarget === 'spk' ? spkId : undefined,
      qty,
      unitPriceRp: parsedPrice,
      notes: notes.trim() || undefined,
    });
    onNotify(res.ok, res.message);
    if (res.ok) onClose();
  };

  const opnameDelta =
    modal.kind === 'tx' && modal.txType === 'opname'
      ? qty - modal.item.currentStock
      : 0;

  return (
    <>
      <div className="alora-scrim-frost fixed inset-0 z-40 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inv-modal-title"
          className="alora-modal-enter max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-alora-border bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-alora-border bg-alora-navy px-5 py-3.5 text-white">
            <h3 id="inv-modal-title" className="font-display text-sm font-bold">
              {modal.kind === 'add_item'
                ? 'Tambah Barang Aksesoris / Sparepart'
                : TX_TITLES[modal.txType]}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup dialog"
              className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleValidate} className="space-y-4 p-5 text-xs">
            {modal.kind === 'add_item' ? (
              <AddInventoryItemFields
                skuCode={skuCode}
                onChangeSkuCode={setSkuCode}
                itemName={itemName}
                onChangeItemName={setItemName}
                category={category}
                onChangeCategory={setCategory}
                unit={unit}
                onChangeUnit={setUnit}
                minStock={minStock}
                onChangeMinStock={setMinStock}
                unitPriceRp={newUnitPriceRp}
                onChangeUnitPriceRp={setNewUnitPriceRp}
              />
            ) : (
              <>
                <div className="rounded-xl border border-alora-border bg-alora-linen px-4 py-3">
                  <div className="font-display text-sm font-bold text-[#14171A]">
                    {modal.item.name}
                  </div>
                  <div className="mt-0.5 flex items-center justify-between font-mono text-xs text-[#334155]">
                    <span>{modal.item.skuCode}</span>
                    <span>
                      Stok Sistem:{' '}
                      <strong className="text-[#14171A]">
                        {formatQty(modal.item.currentStock, modal.item.unit)}
                      </strong>
                    </span>
                  </div>
                </div>

                {modal.txType === 'out' ? (
                  <div>
                    <label className="mb-1.5 block font-semibold text-[#14171A]">
                      Tujuan Pemakaian Barang
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setAllocationTarget('spk')}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left font-semibold transition ${
                          allocationTarget === 'spk'
                            ? 'border-alora-navy bg-alora-navy text-white'
                            : 'border-alora-border-strong bg-alora-linen text-[#334155]'
                        }`}
                      >
                        Alokasi Seri SPK
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllocationTarget('umum')}
                        className={`min-h-11 rounded-xl border px-3 py-2 text-left font-semibold transition ${
                          allocationTarget === 'umum'
                            ? 'border-alora-navy bg-alora-navy text-white'
                            : 'border-alora-border-strong bg-alora-linen text-[#334155]'
                        }`}
                      >
                        Umum / Lantai Jahit
                      </button>
                    </div>
                  </div>
                ) : null}

                {modal.txType === 'return_from_spk' ||
                (modal.txType === 'out' && allocationTarget === 'spk') ? (
                  <div>
                    <label className="mb-1.5 block font-semibold text-[#14171A]">
                      Pilih Seri SPK Produksi
                    </label>
                    <select
                      value={spkId}
                      onChange={(e) => setSpkId(e.target.value)}
                      className={`${INPUT_CLS} appearance-none min-w-0 pr-9 font-medium`}
                    >
                      {activeSpks.length === 0 ? (
                        <option value="">— Belum ada data tersedia —</option>
                      ) : (
                        activeSpks.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.spkCode} — {modelMap.get(s.modelId)?.modelName ?? s.modelId}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block font-semibold text-[#14171A]">
                      {modal.txType === 'opname'
                        ? `Stok Fisik Aktual (${modal.item.unit})`
                        : `Jumlah (${modal.item.unit})`}
                    </label>
                    <input
                      type="number"
                      min={modal.txType === 'opname' ? 0 : 1}
                      max={modal.txType === 'out' ? modal.item.currentStock : undefined}
                      value={qty}
                      onChange={(e) => setQty(Number(e.target.value))}
                      className={`${INPUT_CLS} font-mono font-bold tabular-nums`}
                    />
                  </div>

                  {modal.txType === 'in' ? (
                    <div>
                      <label className="mb-1.5 block font-semibold text-[#14171A]">
                        Harga Beli Satuan Baru Rp (Opsional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={inUnitPriceInput}
                        onChange={(e) => setInUnitPriceInput(e.target.value)}
                        placeholder="Kosongkan jika tetap"
                        className={`${INPUT_CLS} font-mono tabular-nums`}
                      />
                    </div>
                  ) : null}

                  {modal.txType === 'opname' ? (
                    <div className="flex flex-col justify-end rounded-xl border border-alora-border bg-alora-linen px-3 py-2 font-mono">
                      <span className="text-[11px] text-[#334155]">Selisih Hitung:</span>
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          opnameDelta < 0
                            ? 'text-red-700'
                            : opnameDelta > 0
                            ? 'text-emerald-700'
                            : 'text-[#14171A]'
                        }`}
                      >
                        {opnameDelta > 0 ? `+${opnameDelta}` : opnameDelta}{' '}
                        {modal.item.unit}
                      </span>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1.5 block font-semibold text-[#14171A]">
                    Catatan Mutasi
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Contoh: Nota beli #812 / Sisa kancing SPK / Hitung rak..."
                    className={INPUT_CLS}
                  />
                </div>
              </>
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
        title={
          modal.kind === 'add_item'
            ? 'Simpan Barang Baru'
            : `Konfirmasi ${TX_TITLES[modal.txType]}`
        }
        description="Perubahan akan langsung memperbarui saldo persediaan aksesoris dan riwayat mutasi."
        variant={
          modal.kind === 'tx' && modal.txType === 'opname' && opnameDelta < 0
            ? 'danger'
            : 'navy'
        }
        details={
          modal.kind === 'add_item'
            ? [
                { label: 'Kode & Nama', value: `${skuCode} — ${itemName}` },
                { label: 'Kategori / Satuan', value: `${category.toUpperCase()} / ${unit}` },
                { label: 'Stok Minimum', value: `${minStock} ${unit}` },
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
