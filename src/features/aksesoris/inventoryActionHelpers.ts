import {
  getWarehouseNameById,
  normalizeInventoryStockByWarehouse,
} from '../../data/seedWarehouses';
import {
  getSpkAccessoryReturnAllowance,
  isSpkEligibleForAccessoryMutation,
} from '../../domain/inventoryReturnAllowance';
import type {
  InventoryAllocationTarget,
  InventoryCategory,
  InventoryItem,
  InventoryTransaction,
  InventoryTxType,
  ProductionSpk,
  UserProfile,
  WarehouseSite,
} from '../../types';
import { formatRp } from '../../utils/formatters';
import type { InventoryModalMode } from './InventoryActionModal';

export const TX_TITLES: Record<InventoryTxType, string> = {
  in: 'Stok Masuk Aksesoris / Sparepart',
  out: 'Pengeluaran Barang ke Produksi',
  return_from_spk: 'Pengembalian Sisa Barang dari SPK',
  opname: 'Stock Opname (Penyesuaian Fisik)',
  transfer: 'Transfer Antar Gudang',
};

export function validateInventoryModalInput(params: {
  modal: InventoryModalMode;
  skuCode: string;
  itemName: string;
  inUnitPriceInput: string;
  qty: number;
  allocationTarget: InventoryAllocationTarget;
  spkId: string;
  warehouseId: string;
  defaultWhId: string;
  warehouses: readonly WarehouseSite[];
  inventoryItems: readonly InventoryItem[];
  inventoryTransactions: readonly InventoryTransaction[];
  spks: readonly ProductionSpk[];
}): string | null {
  const { modal } = params;
  if (modal.kind === 'add_item' || modal.kind === 'edit_item') {
    const cleanSku = params.skuCode.trim().toUpperCase();
    const cleanName = params.itemName.trim();
    if (!cleanSku && !cleanName) return 'Kode barang dan nama barang wajib diisi.';
    if (!cleanSku) return 'Kode barang wajib diisi.';
    if (!cleanName) return 'Nama barang wajib diisi.';
    const excludeId = modal.kind === 'edit_item' ? modal.item.id : undefined;
    const dup = params.inventoryItems.find(
      (it) => it.id !== excludeId && it.skuCode.trim().toUpperCase() === cleanSku,
    );
    return dup ? `Kode SKU ${cleanSku} sudah digunakan oleh ${dup.name}.` : null;
  }
  if (modal.kind === 'set_price') {
    const parsed = Number(params.inUnitPriceInput);
    if (!params.inUnitPriceInput.trim() || !Number.isFinite(parsed) || Math.round(parsed) <= 0) {
      return 'Masukkan harga satuan barang lebih dari Rp 0.';
    }
    return null;
  }
  const { txType, item } = modal;
  const stockAtWh =
    normalizeInventoryStockByWarehouse(item, params.defaultWhId)[params.warehouseId] ?? 0;
  if (txType !== 'opname' && params.qty <= 0) return 'Jumlah mutasi harus lebih dari 0.';
  if (txType === 'opname' && params.qty < 0) return 'Stok fisik hasil hitung tidak boleh negatif.';
  if (txType === 'out' && params.qty > stockAtWh) {
    return `Stok di ${getWarehouseNameById(params.warehouseId, params.warehouses)} tidak mencukupi (tersedia ${stockAtWh} ${item.unit}).`;
  }
  if ((txType === 'return_from_spk' || (txType === 'out' && params.allocationTarget === 'spk')) && !params.spkId) {
    return txType === 'return_from_spk'
      ? 'Belum ada SPK aktif yang memakai barang ini.'
      : 'Pilih nomor SPK terlebih dahulu.';
  }
  if (txType === 'return_from_spk') {
    const targetSpk = params.spks.find((s) => s.id === params.spkId);
    if (!isSpkEligibleForAccessoryMutation(targetSpk)) {
      return 'Pengembalian barang hanya diizinkan untuk SPK yang masih aktif.';
    }
    const allowance = getSpkAccessoryReturnAllowance(params.inventoryTransactions, targetSpk.id, item.id);
    if (allowance.netIssuedQty <= 0) {
      return `Barang ${item.name} belum memiliki pemakaian aktif pada ${targetSpk.spkCode}.`;
    }
    if (params.qty > allowance.netIssuedQty) {
      return `Jumlah retur melebihi sisa pemakaian pada ${targetSpk.spkCode} (maksimal ${allowance.netIssuedQty} ${item.unit}).`;
    }
  }
  return null;
}

export function buildInventoryModalCopy(params: {
  modal: InventoryModalMode;
  skuCode: string;
  itemName: string;
  category: InventoryCategory;
  unit: string;
  minStock: number;
  photoUrl: string;
  supplierName?: string;
  inUnitPriceInput: string;
  qty: number;
  warehouseId: string;
  notes: string;
  warehouses: readonly WarehouseSite[];
  currentUser: UserProfile | null;
  showWarehouse?: boolean;
}): {
  modalTitle: string;
  confirmTitle: string;
  confirmDescription: string;
  confirmDetails: Array<{ label: string; value: string }>;
} {
  const { modal } = params;
  const isPriceAdjust = modal.kind === 'set_price' && modal.item.unitPriceRp > 0;
  const modalTitle =
    modal.kind === 'add_item'
      ? 'Tambah Barang Aksesoris / Sparepart'
      : modal.kind === 'edit_item'
        ? 'Edit Master Barang Aksesoris / Sparepart'
        : modal.kind === 'set_price'
          ? (isPriceAdjust ? 'Penyesuaian Harga Satuan Aksesoris' : 'Atur Harga Satuan Aksesoris / Sparepart')
          : TX_TITLES[modal.txType];

  const confirmTitle =
    modal.kind === 'add_item'
      ? 'Simpan Barang Baru'
      : modal.kind === 'edit_item'
        ? 'Simpan Perubahan Master Barang'
        : modal.kind === 'set_price'
          ? (isPriceAdjust ? 'Terapkan Penyesuaian Harga?' : 'Simpan Harga Satuan Barang')
          : `Konfirmasi ${TX_TITLES[modal.txType]}`;

  const confirmDescription =
    modal.kind === 'edit_item'
      ? 'Perubahan identitas master dan foto sampel akan disimpan tanpa mengubah jumlah stok sistem.'
      : modal.kind === 'set_price'
        ? (isPriceAdjust
          ? (params.showWarehouse === false
            ? 'Harga satuan baru memperbarui nilai stok aksesoris sambil menjaga biaya historis SPK tetap akurat.'
            : 'Harga satuan baru memperbarui nilai stok aksesoris lintas gudang sambil menjaga biaya historis SPK tetap akurat.')
          : 'Harga satuan akan memperbarui nilai stok aksesoris dan melengkapi mutasi SPK yang belum memiliki harga.')
        : 'Perubahan akan langsung memperbarui saldo persediaan aksesoris dan riwayat mutasi.';

  if (modal.kind === 'add_item' || modal.kind === 'edit_item') {
    const existingSupplier = modal.kind === 'edit_item' ? (modal.item.supplierName?.trim() ?? '') : '';
    const trimmedSupplier = params.supplierName !== undefined ? params.supplierName.trim() : existingSupplier;
    const showSupplierRow = Boolean(trimmedSupplier || existingSupplier);
    return {
      modalTitle, confirmTitle, confirmDescription,
      confirmDetails: [
        { label: 'Kode & Nama', value: `${params.skuCode} • ${params.itemName}` },
        { label: 'Kategori / Satuan', value: `${params.category.charAt(0).toUpperCase()}${params.category.slice(1)} / ${params.unit}` },
        { label: 'Stok Minimum', value: `${params.minStock} ${params.unit}` },
        { label: 'Foto Sampel', value: params.photoUrl.trim() ? 'Foto terkompresi terpasang' : 'Ikon Kategori Otomatis (belum diunggah)' },
        ...(showSupplierRow ? [{ label: 'Supplier', value: trimmedSupplier || 'Belum tercatat' }] : []),
      ],
    };
  }
  if (modal.kind === 'set_price') {
    const parsedPrice = Math.round(Number(params.inUnitPriceInput) || 0);
    return {
      modalTitle, confirmTitle, confirmDescription,
      confirmDetails: [
        { label: 'Barang', value: `${modal.item.skuCode} • ${modal.item.name}` },
        { label: 'Harga Baru', value: `${formatRp(parsedPrice, params.currentUser)} / ${modal.item.unit}` },
        { label: 'Nilai Stok', value: `${formatRp(modal.item.currentStock * modal.item.unitPriceRp, params.currentUser)} → ${formatRp(modal.item.currentStock * parsedPrice, params.currentUser)}` },
        ...(params.notes.trim() ? [{ label: 'Catatan', value: params.notes.trim() }] : []),
      ],
    };
  }
  return {
    modalTitle, confirmTitle, confirmDescription,
    confirmDetails: [
      { label: 'Barang', value: `${modal.item.skuCode} • ${modal.item.name}` },
      ...(params.showWarehouse === false ? [] : [{ label: 'Lokasi Gudang', value: getWarehouseNameById(params.warehouseId, params.warehouses) }]),
      { label: modal.txType === 'opname' ? 'Stok Fisik Baru' : 'Jumlah Mutasi', value: `${params.qty} ${modal.item.unit}` },
    ],
  };
}
