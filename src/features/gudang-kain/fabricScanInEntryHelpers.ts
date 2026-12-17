import { resolveDefaultReturRackCode } from '../../domain/spkRollAndQuarantineMetrics';
import type { ScanInEntryType, WarehouseSite } from '../../types';

/** Permintaan lompat ke Scan Masuk dengan jenis penerimaan tertentu (mis. dari banner jemput roll cacat). */
export interface ScanInEntryRequest {
  seq: number;
  entryType: ScanInEntryType;
  warehouseId?: string;
}

export const SCAN_IN_ENTRY_TYPES: readonly ScanInEntryType[] = [
  'supplier_receipt',
  'return_from_gelar',
  'return_defective_gelar',
];

export interface ScanInEntryMeta {
  cardLabel: string;
  shortLabel: string;
  emptyText: string;
  buttonLabel: string;
  modalTitle: string;
  rackPlaceholder: string;
  defaultReceivingLocation: string;
  selectableEmptyText: string;
}

export const SCAN_IN_ENTRY_META: Record<ScanInEntryType, ScanInEntryMeta> = {
  supplier_receipt: {
    cardLabel: 'Terima Kain Baru dari Supplier',
    shortLabel: 'Kain Baru',
    emptyText: 'Seluruh roll kain sudah tersimpan di rak gudang.',
    buttonLabel: 'Scan Masuk ke Rak',
    modalTitle: 'Scan Masuk Roll Kain ke Rak',
    rackPlaceholder: 'Contoh: BP-A1',
    defaultReceivingLocation: 'Gudang Kain',
    selectableEmptyText: 'Tidak ada roll kain yang menunggu Scan-In ke rak.',
  },
  return_from_gelar: {
    cardLabel: 'Terima Roll Bagus dari Meja Gelar',
    shortLabel: 'Roll Bagus',
    emptyText: 'Tidak ada roll bagus dari meja gelar yang menunggu diterima di rak.',
    buttonLabel: 'Scan Terima Roll Bagus ke Rak',
    modalTitle: 'Scan Terima Roll Bagus dari Meja Gelar',
    rackPlaceholder: 'Contoh: BP-A1',
    defaultReceivingLocation: 'Ruang Produksi',
    selectableEmptyText: 'Tidak ada roll bagus dari meja gelar yang menunggu diterima kembali.',
  },
  return_defective_gelar: {
    cardLabel: 'Terima Roll Cacat dari Meja Gelar (Retur)',
    shortLabel: 'Roll Cacat',
    emptyText: 'Tidak ada roll cacat yang menunggu dijemput dari Ruang Produksi.',
    buttonLabel: 'Scan Terima ke Rak Retur',
    modalTitle: 'Scan Terima Roll Cacat ke Rak Retur',
    rackPlaceholder: 'Contoh: BP-RETUR-01',
    defaultReceivingLocation: 'Ruang Produksi',
    selectableEmptyText: 'Tidak ada roll cacat yang menunggu dijemput dari Ruang Produksi.',
  },
};

export const RETUR_RACK_HELPER_NOTE =
  'Roll cacat wajib disimpan di rak khusus retur (mis. BP-RETUR-01), terpisah dari rak stok kain bagus.';

/** Kode rak bawaan: `<PREFIX>-A1` untuk roll bagus, `<PREFIX>-RETUR-01` untuk roll cacat. */
export function resolveScanInDefaultRack(
  entryType: ScanInEntryType,
  warehouseId?: string,
  warehouses?: readonly WarehouseSite[],
): string {
  const returRack = resolveDefaultReturRackCode(warehouseId, warehouses);
  if (entryType === 'return_defective_gelar') return returRack;
  return `${returRack.replace(/-RETUR-01$/, '')}-A1`;
}
