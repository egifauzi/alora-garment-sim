import type {
  CustomerReturn,
  FinishedGoodsBatch,
  FinishedGoodsUnit,
  GarmentSize,
  InventoryItem,
  InventoryTransaction,
  OutboundLog,
} from '../types';
import { RICH_INVENTORY_SWATCHES } from './seedRichSwatches';

export const RICH_FG_BATCHES: FinishedGoodsBatch[] = [
  { id: 'fgb-k01', batchQr: 'ALR-B-00201', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', grade: 'A', trackingMode: 'per_pcs', sizeLabel: 'MIX', rackLocation: 'BP-FG-A1', initialPcs: 66, inStockPcs: 50, shippedPcs: 16, status: 'in_stock', createdAt: '2026-11-22T14:05:00+07:00', scannedInAt: '2026-11-22T15:00:00+07:00' },
  { id: 'fgb-k02', batchQr: 'ALR-B-00202', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-GRADE-B', initialPcs: 4, inStockPcs: 4, shippedPcs: 0, status: 'in_stock', createdAt: '2026-11-21T16:10:00+07:00', scannedInAt: '2026-11-22T15:10:00+07:00' },
  { id: 'fgb-k03', batchQr: 'ALR-B-00203', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral', grade: 'A', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-A2', initialPcs: 40, inStockPcs: 15, shippedPcs: 25, status: 'in_stock', createdAt: '2026-11-22T16:05:00+07:00', scannedInAt: '2026-11-23T15:00:00+07:00' },
  { id: 'fgb-k04', batchQr: 'ALR-B-00204', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', grade: 'A', trackingMode: 'batch', sizeLabel: 'ALL', rackLocation: 'BP-FG-B1', initialPcs: 48, inStockPcs: 18, shippedPcs: 27, status: 'in_stock', createdAt: '2026-11-25T16:35:00+07:00', scannedInAt: '2026-11-26T10:00:00+07:00' },
  { id: 'fgb-k05', batchQr: 'ALR-B-00205', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha', grade: 'B', trackingMode: 'batch', sizeLabel: 'ALL', rackLocation: 'BP-FG-GRADE-B', initialPcs: 5, inStockPcs: 3, shippedPcs: 2, status: 'in_stock', createdAt: '2026-11-25T14:10:00+07:00', scannedInAt: '2026-11-26T16:00:00+07:00' },
  { id: 'fgb-k06', batchQr: 'ALR-B-00206', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', grade: 'A', trackingMode: 'per_pcs', sizeLabel: 'MIX', rackLocation: 'BP-FG-B2', initialPcs: 30, inStockPcs: 20, shippedPcs: 10, status: 'in_stock', createdAt: '2026-12-03T11:05:00+07:00', scannedInAt: '2026-12-03T13:30:00+07:00' },
  { id: 'fgb-k07', batchQr: 'ALR-B-00207', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-GRADE-B', initialPcs: 2, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-02T14:05:00+07:00' },
  { id: 'fgb-k08', batchQr: 'ALR-B-00208', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', grade: 'A', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-B3', initialPcs: 20, inStockPcs: 12, shippedPcs: 8, status: 'in_stock', createdAt: '2026-12-04T10:35:00+07:00', scannedInAt: '2026-12-04T13:00:00+07:00' },
  { id: 'fgb-k09', batchQr: 'ALR-B-00209', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-GRADE-B', initialPcs: 1, inStockPcs: 1, shippedPcs: 0, status: 'in_stock', createdAt: '2026-12-03T14:35:00+07:00', scannedInAt: '2026-12-04T13:10:00+07:00' },
  { id: 'fgb-k10', batchQr: 'ALR-B-00210', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', grade: 'A', trackingMode: 'per_pcs', sizeLabel: 'MIX', rackLocation: 'BP-FG-C1', initialPcs: 14, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-05T11:05:00+07:00' },
  { id: 'fgb-k11', batchQr: 'ALR-B-00211', spkId: 'spk-kaya-004', spkMotifId: 'spkm-k004-kotak', grade: 'B', trackingMode: 'batch', sizeLabel: 'MIX', rackLocation: 'BP-FG-GRADE-B', initialPcs: 2, inStockPcs: 0, shippedPcs: 0, status: 'pending_scan_in', createdAt: '2026-12-04T14:35:00+07:00' },
];

const SIZE_CYCLE: readonly GarmentSize[] = ['S', 'M', 'L', 'XL'];

function makeUnitQr(batchCode: string, seq: number): string {
  return `ALR-U-${batchCode}${String(seq).padStart(4, '0')}`;
}

function buildRichFgUnits(): FinishedGoodsUnit[] {
  const units: FinishedGoodsUnit[] = [];
  // fgb-k01 (66 units): 1..2 restocked in_stock, 3..18 shipped (16 pcs), 19..66 in_stock (48 pcs) => 50 in_stock + 16 shipped
  for (let i = 1; i <= 66; i++) {
    const isShipped = i >= 3 && i <= 18;
    units.push({
      id: `fgu-k01-${String(i).padStart(3, '0')}`,
      unitQr: makeUnitQr('201', i),
      batchId: 'fgb-k01',
      sizeLabel: SIZE_CYCLE[(i - 1) % SIZE_CYCLE.length],
      status: isShipped ? 'shipped' : 'in_stock',
      scannedInAt: '2026-11-22T15:00:00+07:00',
      ...(isShipped ? { shippedAt: '2026-11-24T09:30:00+07:00' } : {}),
    });
  }
  // fgb-k06 (30 units): 1..10 shipped, 11..30 in_stock
  for (let i = 1; i <= 30; i++) {
    const isShipped = i <= 10;
    units.push({
      id: `fgu-k06-${String(i).padStart(3, '0')}`,
      unitQr: makeUnitQr('206', i),
      batchId: 'fgb-k06',
      sizeLabel: SIZE_CYCLE[(i - 1) % SIZE_CYCLE.length],
      status: isShipped ? 'shipped' : 'in_stock',
      scannedInAt: '2026-12-03T13:30:00+07:00',
      ...(isShipped ? { shippedAt: '2026-12-04T09:15:00+07:00' } : {}),
    });
  }
  // fgb-k10 (14 units): all pending_scan_in (QR printed after steam, awaiting Gudang Jadi Scan-In)
  for (let i = 1; i <= 14; i++) {
    units.push({
      id: `fgu-k10-${String(i).padStart(3, '0')}`,
      unitQr: makeUnitQr('210', i),
      batchId: 'fgb-k10',
      sizeLabel: SIZE_CYCLE[(i - 1) % SIZE_CYCLE.length],
      status: 'pending_scan_in',
    });
  }
  return units;
}

export const RICH_FG_UNITS: FinishedGoodsUnit[] = buildRichFgUnits();

export const RICH_OUTBOUND_LOGS: OutboundLog[] = [
  {
    id: 'out-k01', batchId: 'fgb-k01', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka',
    grade: 'A', qtyPcs: 18, destination: 'Agen Grosir Pasar Baru Bandung',
    unitQrs: Array.from({ length: 18 }, (_, i) => makeUnitQr('201', i + 1)),
    shippedAt: '2026-11-24T09:30:00+07:00',
  },
  {
    id: 'out-k02', batchId: 'fgb-k03', spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-floral',
    grade: 'A', qtyPcs: 25, destination: 'Butik Muslimah Tanah Abang Blok B',
    unitQrs: [], shippedAt: '2026-11-25T10:15:00+07:00',
  },
  {
    id: 'out-k03', batchId: 'fgb-k04', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha',
    grade: 'A', qtyPcs: 30, destination: 'Order Shopee & TikTok Official Alora',
    unitQrs: [], shippedAt: '2026-11-27T14:00:00+07:00',
  },
  {
    id: 'out-k04', batchId: 'fgb-k05', spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha',
    grade: 'B', qtyPcs: 2, destination: 'Bazar Obral Akhir Bulan Tasikmalaya',
    unitQrs: [], shippedAt: '2026-11-29T16:00:00+07:00',
  },
  {
    id: 'out-k05', batchId: 'fgb-k06', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-hitam',
    grade: 'A', qtyPcs: 10, destination: 'Reseller Utama Garut & Ciamis',
    unitQrs: Array.from({ length: 10 }, (_, i) => makeUnitQr('206', i + 1)),
    shippedAt: '2026-12-04T09:15:00+07:00',
  },
  {
    id: 'out-k06', batchId: 'fgb-k08', spkId: 'spk-kaya-003', spkMotifId: 'spkm-k003-dusty',
    grade: 'A', qtyPcs: 8, destination: 'Toko Busana Siliwangi Cirebon',
    unitQrs: [], shippedAt: '2026-12-04T16:20:00+07:00',
  },
];

export const RICH_CUSTOMER_RETURNS: CustomerReturn[] = [
  {
    id: 'cret-k01', outboundId: 'out-k01', batchId: 'fgb-k01',
    spkId: 'spk-kaya-001', spkMotifId: 'spkm-k001-polka',
    originalGrade: 'A', finalGrade: 'A', qtyPcs: 2, status: 'restocked',
    reason: 'Tukar ukuran dari agen Bandung — baju utuh lolos kembali ke Grade A',
    returnedAt: '2026-11-26T10:00:00+07:00', resolvedAt: '2026-11-26T14:30:00+07:00',
  },
  {
    id: 'cret-k02', outboundId: 'out-k03', batchId: 'fgb-k04',
    spkId: 'spk-kaya-002', spkMotifId: 'spkm-k002-mocha',
    originalGrade: 'A', finalGrade: 'B', qtyPcs: 3, status: 'restocked',
    reason: 'Paket COD gagal serah & terkena noda ekspedisi — dialihkan ke Grade B Obral',
    returnedAt: '2026-11-28T11:00:00+07:00', resolvedAt: '2026-11-28T15:30:00+07:00',
  },
];

export const RICH_INVENTORY_ITEMS: InventoryItem[] = [
  { id: 'inv-kancing-navy', skuCode: 'ACC-KNC-14', name: 'Kancing Kemeja Navy 14mm', category: 'aksesoris', unit: 'pcs', currentStock: 850, minStock: 1000, unitPriceRp: 150, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-KNC-14'], updatedAt: '2026-12-05T16:00:00+07:00' },
  { id: 'inv-kancing-mutiara', skuCode: 'ACC-KNC-12', name: 'Kancing Mutiara Gold 12mm', category: 'aksesoris', unit: 'pcs', currentStock: 1400, minStock: 600, unitPriceRp: 200, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-KNC-12'], updatedAt: '2026-12-03T16:00:00+07:00' },
  { id: 'inv-resleting-jepang', skuCode: 'ACC-ZIP-25', name: 'Resleting Jepang Busui 25cm', category: 'aksesoris', unit: 'pcs', currentStock: 420, minStock: 250, unitPriceRp: 1800, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-ZIP-25'], updatedAt: '2026-12-02T16:00:00+07:00' },
  { id: 'inv-benang-poly', skuCode: 'ACC-BNG-402', name: 'Benang Jahit Polyester 40/2', category: 'aksesoris', unit: 'cones', currentStock: 95, minStock: 80, unitPriceRp: 12000, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-BNG-402'], updatedAt: '2026-12-05T16:30:00+07:00' },
  { id: 'inv-karet-pinggang', skuCode: 'ACC-KRT-30', name: 'Karet Elastis Pinggang 3cm', category: 'aksesoris', unit: 'roll', currentStock: 14, minStock: 20, unitPriceRp: 35000, rackLocation: 'BP-ACC-01', updatedAt: '2026-12-04T15:00:00+07:00' },
  { id: 'inv-hangtag-alora', skuCode: 'KEM-HTG-ALR', name: 'Hangtag & Woven Label Alora Garment', category: 'kemasan', unit: 'set', currentStock: 2100, minStock: 800, unitPriceRp: 650, rackLocation: 'BP-KMS-01', photoUrl: RICH_INVENTORY_SWATCHES['KEM-HTG-ALR'], updatedAt: '2026-12-02T16:15:00+07:00' },
  { id: 'inv-polybag-opp', skuCode: 'KEM-PLB-3040', name: 'Polybag OPP Seal 30x40cm', category: 'kemasan', unit: 'pcs', currentStock: 1800, minStock: 1000, unitPriceRp: 350, rackLocation: 'BP-KMS-01', photoUrl: RICH_INVENTORY_SWATCHES['KEM-PLB-3040'], updatedAt: '2026-11-30T16:00:00+07:00' },
  { id: 'inv-karung-bal', skuCode: 'KEM-KRG-80', name: 'Karung Goni Packing Grosir', category: 'kemasan', unit: 'lembar', currentStock: 65, minStock: 50, unitPriceRp: 4500, rackLocation: 'BP-KMS-01', updatedAt: '2026-12-04T17:00:00+07:00' },
  { id: 'inv-jarum-db1', skuCode: 'SPR-JRM-DB1', name: 'Jarum Jahit Organ DBx1 #11', category: 'sparepart', unit: 'bungkus', currentStock: 8, minStock: 12, unitPriceRp: 24000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-JRM-DB1'], updatedAt: '2026-12-04T09:00:00+07:00' },
  { id: 'inv-oli-mesin', skuCode: 'SPR-OLI-1L', name: 'Oli Mesin High-Speed Juki 1 Liter', category: 'sparepart', unit: 'botol', currentStock: 11, minStock: 6, unitPriceRp: 45000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-OLI-1L'], updatedAt: '2026-12-03T09:00:00+07:00' },
  { id: 'inv-kancing-batok', skuCode: 'ACC-KNC-BTK', name: 'Kancing Batok Kelapa 18mm', category: 'aksesoris', unit: 'pcs', currentStock: 950, minStock: 500, unitPriceRp: 300, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-KNC-BTK'], updatedAt: '2026-12-04T16:00:00+07:00' },
  { id: 'inv-tali-kur', skuCode: 'ACC-TLK-05', name: 'Tali Kur Prusik 5mm Marun', category: 'aksesoris', unit: 'roll', currentStock: 20, minStock: 10, unitPriceRp: 22000, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-TLK-05'], updatedAt: '2026-12-04T16:10:00+07:00' },
  { id: 'inv-renda-katun', skuCode: 'ACC-RND-03', name: 'Renda Katun Bordir 3cm', category: 'aksesoris', unit: 'roll', currentStock: 12, minStock: 8, unitPriceRp: 45000, rackLocation: 'BP-ACC-01', photoUrl: RICH_INVENTORY_SWATCHES['ACC-RND-03'], updatedAt: '2026-12-04T16:20:00+07:00' },
  { id: 'inv-sekoci-set', skuCode: 'SPR-SKC-01', name: 'Sekoci & Rumah Sekoci Mesin Jahit', category: 'sparepart', unit: 'set', currentStock: 18, minStock: 10, unitPriceRp: 38000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-SKC-01'], updatedAt: '2026-12-03T09:10:00+07:00' },
  { id: 'inv-pisau-potong', skuCode: 'SPR-PSO-08', name: 'Pisau Mesin Potong KM 8 Inch', category: 'sparepart', unit: 'pcs', currentStock: 5, minStock: 3, unitPriceRp: 185000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-PSO-08'], updatedAt: '2026-12-03T09:20:00+07:00' },
  { id: 'inv-dinamo-servo', skuCode: 'SPR-DNM-SV1', name: 'Dinamo Servo Mesin Jahit 550W', category: 'sparepart', unit: 'unit', currentStock: 3, minStock: 2, unitPriceRp: 550000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-DNM-SV1'], updatedAt: '2026-12-03T09:30:00+07:00' },
  { id: 'inv-lampu-led', skuCode: 'SPR-LMP-LED', name: 'Lampu LED Mesin Jahit Magnet 30 Titik', category: 'sparepart', unit: 'pcs', currentStock: 22, minStock: 12, unitPriceRp: 28000, rackLocation: 'BP-PRT-01', photoUrl: RICH_INVENTORY_SWATCHES['SPR-LMP-LED'], updatedAt: '2026-12-03T09:40:00+07:00' },
];

export const RICH_INVENTORY_TXS: InventoryTransaction[] = [
  { id: 'itx-k01', itemId: 'inv-kancing-navy', txType: 'in', allocationTarget: 'umum', qty: 1800, unitPriceRp: 150, notes: 'Belanja awal kancing kemeja 14mm', createdAt: '2026-11-15T09:00:00+07:00' },
  { id: 'itx-k02', itemId: 'inv-kancing-mutiara', txType: 'in', allocationTarget: 'umum', qty: 2200, unitPriceRp: 200, notes: 'Belanja awal kancing mutiara gold', createdAt: '2026-11-15T09:10:00+07:00' },
  { id: 'itx-k03', itemId: 'inv-resleting-jepang', txType: 'in', allocationTarget: 'umum', qty: 510, unitPriceRp: 1800, notes: 'Belanja resleting Jepang 25cm', createdAt: '2026-11-15T09:20:00+07:00' },
  { id: 'itx-k04', itemId: 'inv-benang-poly', txType: 'in', allocationTarget: 'umum', qty: 105, unitPriceRp: 12000, notes: 'Belanja benang jahit 40/2', createdAt: '2026-11-15T09:30:00+07:00' },
  { id: 'itx-k05', itemId: 'inv-karet-pinggang', txType: 'in', allocationTarget: 'umum', qty: 16, unitPriceRp: 35000, notes: 'Belanja karet pinggang kulot 3cm', createdAt: '2026-11-15T09:40:00+07:00' },
  { id: 'itx-k06', itemId: 'inv-hangtag-alora', txType: 'in', allocationTarget: 'umum', qty: 2500, unitPriceRp: 650, notes: 'Cetak hangtag & woven label Alora', createdAt: '2026-11-15T10:00:00+07:00' },
  { id: 'itx-k07', itemId: 'inv-polybag-opp', txType: 'in', allocationTarget: 'umum', qty: 1950, unitPriceRp: 350, notes: 'Belanja polybag OPP bening', createdAt: '2026-11-15T10:15:00+07:00' },
  { id: 'itx-k08', itemId: 'inv-karung-bal', txType: 'in', allocationTarget: 'umum', qty: 75, unitPriceRp: 4500, notes: 'Stok karung bal ekspedisi', createdAt: '2026-11-15T10:30:00+07:00' },
  { id: 'itx-k09', itemId: 'inv-jarum-db1', txType: 'in', allocationTarget: 'umum', qty: 12, unitPriceRp: 24000, notes: 'Stok jarum jahit Organ DBx1', createdAt: '2026-11-15T10:45:00+07:00' },
  { id: 'itx-k10', itemId: 'inv-oli-mesin', txType: 'in', allocationTarget: 'umum', qty: 14, unitPriceRp: 45000, notes: 'Stok oli mesin high-speed', createdAt: '2026-11-15T11:00:00+07:00' },
  { id: 'itx-k35', itemId: 'inv-kancing-batok', txType: 'in', allocationTarget: 'umum', qty: 950, unitPriceRp: 300, notes: 'Belanja kancing batok kelapa untuk gamis & tunik', createdAt: '2026-11-15T11:10:00+07:00' },
  { id: 'itx-k36', itemId: 'inv-tali-kur', txType: 'in', allocationTarget: 'umum', qty: 20, unitPriceRp: 22000, notes: 'Belanja tali kur prusik untuk serut pinggang & hoodie', createdAt: '2026-11-15T11:20:00+07:00' },
  { id: 'itx-k37', itemId: 'inv-renda-katun', txType: 'in', allocationTarget: 'umum', qty: 12, unitPriceRp: 45000, notes: 'Belanja renda katun bordir untuk gamis premium', createdAt: '2026-11-15T11:30:00+07:00' },
  { id: 'itx-k38', itemId: 'inv-sekoci-set', txType: 'in', allocationTarget: 'umum', qty: 18, unitPriceRp: 38000, notes: 'Stok sekoci & rumah sekoci cadangan Blok A-C', createdAt: '2026-11-15T11:40:00+07:00' },
  { id: 'itx-k39', itemId: 'inv-pisau-potong', txType: 'in', allocationTarget: 'umum', qty: 5, unitPriceRp: 185000, notes: 'Stok pisau mesin potong KM meja gelar', createdAt: '2026-11-15T11:50:00+07:00' },
  { id: 'itx-k40', itemId: 'inv-dinamo-servo', txType: 'in', allocationTarget: 'umum', qty: 3, unitPriceRp: 550000, notes: 'Stok dinamo servo cadangan mesin high-speed', createdAt: '2026-11-15T12:00:00+07:00' },
  { id: 'itx-k41', itemId: 'inv-lampu-led', txType: 'in', allocationTarget: 'umum', qty: 22, unitPriceRp: 28000, notes: 'Stok lampu LED magnet untuk stasiun jahit', createdAt: '2026-11-15T12:10:00+07:00' },
  // SPK-001 allocations + excess return (net 154,000 across 110 cut pcs)
  { id: 'itx-k11', itemId: 'inv-kancing-navy', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-001', qty: 600, unitPriceRp: 150, notes: 'Alokasi kancing SPK-2611-001 Melisa', createdAt: '2026-11-17T16:40:00+07:00' },
  { id: 'itx-k12', itemId: 'inv-kancing-navy', txType: 'return_from_spk', allocationTarget: 'spk', spkId: 'spk-kaya-001', qty: 50, unitPriceRp: 150, notes: 'Pengembalian lebihan 50 pcs kancing SPK-2611-001', createdAt: '2026-11-21T16:30:00+07:00' },
  { id: 'itx-k13', itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-001', qty: 110, unitPriceRp: 650, notes: 'Hangtag & label SPK-2611-001', createdAt: '2026-11-17T16:45:00+07:00' },
  // SPK-002 allocations (140,000 across 50 cut pcs)
  { id: 'itx-k14', itemId: 'inv-resleting-jepang', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-002', qty: 50, unitPriceRp: 1800, notes: 'Resleting busui SPK-2611-002 Lala', createdAt: '2026-11-21T15:00:00+07:00' },
  { id: 'itx-k15', itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-002', qty: 50, unitPriceRp: 650, notes: 'Hangtag & label SPK-2611-002', createdAt: '2026-11-21T15:10:00+07:00' },
  { id: 'itx-k16', itemId: 'inv-polybag-opp', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-002', qty: 50, unitPriceRp: 350, notes: 'Polybag SPK-2611-002', createdAt: '2026-11-21T15:15:00+07:00' },
  // SPK-003 allocations + excess return (net 280,000 across 100 cut pcs)
  { id: 'itx-k17', itemId: 'inv-kancing-mutiara', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-003', qty: 625, unitPriceRp: 200, notes: 'Kancing mutiara SPK-2612-003 Safira', createdAt: '2026-11-29T17:10:00+07:00' },
  { id: 'itx-k18', itemId: 'inv-kancing-mutiara', txType: 'return_from_spk', allocationTarget: 'spk', spkId: 'spk-kaya-003', qty: 25, unitPriceRp: 200, notes: 'Kembali sisa 25 kancing SPK-2612-003', createdAt: '2026-12-03T15:00:00+07:00' },
  { id: 'itx-k19', itemId: 'inv-benang-poly', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-003', qty: 5, unitPriceRp: 12000, notes: 'Benang jahit SPK-2612-003', createdAt: '2026-11-29T17:15:00+07:00' },
  { id: 'itx-k20', itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-003', qty: 100, unitPriceRp: 650, notes: 'Hangtag & label SPK-2612-003', createdAt: '2026-11-29T17:20:00+07:00' },
  { id: 'itx-k21', itemId: 'inv-polybag-opp', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-003', qty: 100, unitPriceRp: 350, notes: 'Polybag SPK-2612-003', createdAt: '2026-11-30T16:00:00+07:00' },
  // SPK-004..008 allocations
  { id: 'itx-k22', itemId: 'inv-kancing-navy', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-004', qty: 350, unitPriceRp: 150, notes: 'Kancing SPK-2612-004 Nadine (50 pcs x 7 titik)', createdAt: '2026-12-01T15:30:00+07:00' },
  { id: 'itx-k23', itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-004', qty: 100, unitPriceRp: 650, notes: 'Cadangan hangtag & label SPK-2612-004', createdAt: '2026-12-01T15:35:00+07:00' },
  { id: 'itx-k24', itemId: 'inv-resleting-jepang', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-005', qty: 40, unitPriceRp: 1800, notes: 'Resleting SPK-2612-005 Zahra', createdAt: '2026-12-02T16:00:00+07:00' },
  { id: 'itx-k25', itemId: 'inv-hangtag-alora', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-005', qty: 40, unitPriceRp: 650, notes: 'Hangtag SPK-2612-005 Zahra', createdAt: '2026-12-02T16:15:00+07:00' },
  { id: 'itx-k26', itemId: 'inv-kancing-mutiara', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-006', qty: 200, unitPriceRp: 200, notes: 'Kancing SPK-2612-006 Kinan (50 pcs x 4 titik)', createdAt: '2026-12-03T16:00:00+07:00' },
  { id: 'itx-k27', itemId: 'inv-benang-poly', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-006', qty: 3, unitPriceRp: 12000, notes: 'Benang jahit SPK-2612-006 Kinan', createdAt: '2026-12-03T16:05:00+07:00' },
  { id: 'itx-k28', itemId: 'inv-karet-pinggang', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-007', qty: 2, unitPriceRp: 35000, notes: 'Karet pinggang SPK-2612-007 Arum (staged cutting)', createdAt: '2026-12-04T15:00:00+07:00' },
  { id: 'itx-k29', itemId: 'inv-benang-poly', txType: 'out', allocationTarget: 'spk', spkId: 'spk-kaya-008', qty: 4, unitPriceRp: 12000, notes: 'Benang awal SPK-2612-008 sebelum potong', createdAt: '2026-12-05T10:00:00+07:00' },
  // Floor umum supplies + physical Stock Opname adjustments
  { id: 'itx-k30', itemId: 'inv-oli-mesin', txType: 'out', allocationTarget: 'umum', qty: 3, unitPriceRp: 45000, notes: 'Ganti oli berkala mesin high-speed Blok A-C', createdAt: '2026-12-03T09:00:00+07:00' },
  { id: 'itx-k31', itemId: 'inv-jarum-db1', txType: 'out', allocationTarget: 'umum', qty: 4, unitPriceRp: 24000, notes: 'Kebutuhan rutin jarum jahit lantai produksi', createdAt: '2026-12-04T09:00:00+07:00' },
  { id: 'itx-k32', itemId: 'inv-karung-bal', txType: 'out', allocationTarget: 'umum', qty: 10, unitPriceRp: 4500, notes: 'Packing bal pengiriman luar kota', createdAt: '2026-12-04T17:00:00+07:00' },
  { id: 'itx-k33', itemId: 'inv-kancing-navy', txType: 'opname', allocationTarget: 'umum', qty: -50, unitPriceRp: 150, notes: 'Stock opname mingguan: selisih 50 pcs kancing tercecer', createdAt: '2026-12-05T16:00:00+07:00' },
  { id: 'itx-k34', itemId: 'inv-benang-poly', txType: 'opname', allocationTarget: 'umum', qty: 2, unitPriceRp: 12000, notes: 'Stock opname mingguan: temuan 2 cones cadangan di rak atas', createdAt: '2026-12-05T16:30:00+07:00' },
];
