import type {
  FabricMotif,
  FabricRoll,
  FabricType,
  MasterModel,
  SuratJalanRetur,
  Worker,
} from '../types';
import { RICH_MODEL_SWATCHES, RICH_MOTIF_SWATCHES } from './seedRichSwatches';

export const RICH_MODELS: MasterModel[] = [
  {
    id: 'mdl-melisa', modelCode: 'MDL-MLS', modelName: 'Melisa Oneset Kancing',
    category: 'Oneset Rayon', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-MLS'],
    closureType: 'button', titikKancing: 5, sewingRateRp: 6500, cmtRateRp: 8000,
    lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 98000,
    isActive: true, createdAt: '2026-11-05T08:00:00+07:00', updatedAt: '2026-12-01T09:00:00+07:00',
  },
  {
    id: 'mdl-lala', modelCode: 'MDL-LLA', modelName: 'Lala Gamis Busui Resleting',
    category: 'Gamis Crinkle', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-LLA'],
    closureType: 'zipper', titikKancing: 0, sewingRateRp: 7500, cmtRateRp: 9000,
    lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 115000,
    isActive: true, createdAt: '2026-11-06T08:00:00+07:00', updatedAt: '2026-12-01T09:00:00+07:00',
  },
  {
    id: 'mdl-nadine', modelCode: 'MDL-NDN', modelName: 'Nadine Tunik Kemeja',
    category: 'Tunik Poplin', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-NDN'],
    closureType: 'button', titikKancing: 7, sewingRateRp: 6000, cmtRateRp: 7500,
    lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 89000,
    isActive: true, createdAt: '2026-11-08T08:00:00+07:00', updatedAt: '2026-12-01T09:00:00+07:00',
  },
  {
    id: 'mdl-safira', modelCode: 'MDL-SFR', modelName: 'Safira Gamis Kancing Rempel',
    category: 'Gamis Crinkle', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-SFR'],
    closureType: 'button', titikKancing: 6, sewingRateRp: 8000, cmtRateRp: 9500,
    lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 125000,
    isActive: true, createdAt: '2026-11-10T08:00:00+07:00', updatedAt: '2026-12-02T09:00:00+07:00',
  },
  {
    id: 'mdl-kinan', modelCode: 'MDL-KNN', modelName: 'Kinan Blouse Kerah Shanghai',
    category: 'Blouse Linen', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-KNN'],
    closureType: 'button', titikKancing: 4, sewingRateRp: 5500, cmtRateRp: 7000,
    lubangRatePerTitikRp: 60, pasangRatePerTitikRp: 60, sellingPriceEstimateRp: 82000,
    isActive: true, createdAt: '2026-11-12T08:00:00+07:00', updatedAt: '2026-12-02T09:00:00+07:00',
  },
  {
    id: 'mdl-zahra', modelCode: 'MDL-ZHR', modelName: 'Zahra Abaya Lengan Manset',
    category: 'Abaya Shakila', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-ZHR'],
    closureType: 'zipper', titikKancing: 0, sewingRateRp: 8500, cmtRateRp: 10000,
    lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 135000,
    isActive: true, createdAt: '2026-11-14T08:00:00+07:00', updatedAt: '2026-12-03T09:00:00+07:00',
  },
  {
    id: 'mdl-arum', modelCode: 'MDL-ARM', modelName: 'Arum Kulot Pinggang Karet',
    category: 'Bawahan Rayon', samplePhotoUrl: RICH_MODEL_SWATCHES['MDL-ARM'],
    closureType: 'none', titikKancing: 0, sewingRateRp: 5000, cmtRateRp: 6500,
    lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 74000,
    isActive: true, createdAt: '2026-11-16T08:00:00+07:00', updatedAt: '2026-12-03T09:00:00+07:00',
  },
];

export const RICH_WORKERS: Worker[] = [
  { id: 'wrk-asep', workerCode: 'JHT-001', fullName: 'Mang Asep Supriatna', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-2100-1001', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-elis', workerCode: 'JHT-002', fullName: 'Teh Elis Nurhayati', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-2100-1002', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-ujang', workerCode: 'JHT-003', fullName: 'Kang Ujang Hidayat', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok B', phone: '0813-2100-1003', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-neneng', workerCode: 'JHT-004', fullName: 'Teh Neneng Suryani', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok B', phone: '0813-2100-1004', isActive: true, createdAt: '2026-11-02T08:00:00+07:00' },
  { id: 'wrk-dadan', workerCode: 'JHT-005', fullName: 'Kang Dadan Ramdani', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok C', phone: '0813-2100-1005', isActive: true, createdAt: '2026-11-02T08:00:00+07:00' },
  { id: 'wrk-ai', workerCode: 'JHT-006', fullName: 'Teh Ai Rohimah', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok C', phone: '0813-2100-1006', isActive: true, createdAt: '2026-11-03T08:00:00+07:00' },
  { id: 'wrk-cecep', workerCode: 'JHT-007', fullName: 'Mang Cecep Mulyana', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-2100-1007', isActive: true, createdAt: '2026-11-03T08:00:00+07:00' },
  { id: 'wrk-yana', workerCode: 'JHT-008', fullName: 'Kang Yana Mulyana', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-2100-1008', isActive: true, createdAt: '2026-11-04T08:00:00+07:00' },
  { id: 'wrk-siti', workerCode: 'JHT-009', fullName: 'Teh Siti Maesaroh', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok B', phone: '0813-2100-1009', isActive: true, createdAt: '2026-11-04T08:00:00+07:00' },
  { id: 'wrk-iwan', workerCode: 'JHT-010', fullName: 'Kang Iwan Setiawan', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok C', phone: '0813-2100-1010', isActive: true, createdAt: '2026-11-05T08:00:00+07:00' },
  { id: 'wrk-dewi', workerCode: 'JHT-011', fullName: 'Teh Dewi Lestari', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0813-2100-1011', isActive: true, createdAt: '2026-11-05T08:00:00+07:00' },
  { id: 'wrk-endang', workerCode: 'JHT-012', fullName: 'Mang Endang Koswara', workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok B', phone: '0813-2100-1012', isActive: true, createdAt: '2026-11-06T08:00:00+07:00' },
  { id: 'wrk-cmt-berkah', workerCode: 'CMT-01', fullName: 'CMT Berkah Kawalu', workerType: 'cmt_maklon', mandorGroup: 'Mitra Eksternal', phone: '0812-9900-4411', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-cmt-mandiri', workerCode: 'CMT-02', fullName: 'CMT Mandiri Mangkubumi', workerType: 'cmt_maklon', mandorGroup: 'Mitra Eksternal', phone: '0812-9900-4422', isActive: true, createdAt: '2026-11-04T08:00:00+07:00' },
  { id: 'wrk-cmt-sejahtera', workerCode: 'CMT-03', fullName: 'CMT Sejahtera Indah', workerType: 'cmt_maklon', mandorGroup: 'Mitra Eksternal', phone: '0812-9900-4433', isActive: true, createdAt: '2026-11-06T08:00:00+07:00' },
  { id: 'wrk-knc-yani', workerCode: 'KNC-01', fullName: 'Bi Yani Suryati', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2001', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-knc-rudi', workerCode: 'KNC-02', fullName: 'Rudi Hermawan', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2002', isActive: true, createdAt: '2026-11-01T08:00:00+07:00' },
  { id: 'wrk-knc-tati', workerCode: 'KNC-03', fullName: 'Teh Tati Kartini', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2003', isActive: true, createdAt: '2026-11-05T08:00:00+07:00' },
  { id: 'wrk-knc-wati', workerCode: 'KNC-04', fullName: 'Teh Wati Susilawati', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2004', isActive: true, createdAt: '2026-11-06T08:00:00+07:00' },
  { id: 'wrk-knc-imam', workerCode: 'KNC-05', fullName: 'Imam Syafei', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2005', isActive: true, createdAt: '2026-11-07T08:00:00+07:00' },
  { id: 'wrk-knc-nur', workerCode: 'KNC-06', fullName: 'Teh Nurjanah', workerType: 'operator_kancing', mandorGroup: 'Finishing Kancing', phone: '0813-2100-2006', isActive: true, createdAt: '2026-11-07T08:00:00+07:00' },
];

export const RICH_FABRIC_TYPES: FabricType[] = [
  { id: 'ft-rayon-twill', code: 'RTWL', name: 'Rayon Twill Premium', description: 'Kain rayon jatuh tebal untuk setelan kancing', isActive: true, createdAt: '2026-11-05T08:00:00+07:00' },
  { id: 'ft-crinkle', code: 'CRKL', name: 'Crinkle Airflow', description: 'Ironless tekstur lembut untuk gamis', isActive: true, createdAt: '2026-11-05T08:00:00+07:00' },
  { id: 'ft-poplin', code: 'PPLN', name: 'Katun Poplin Print', description: 'Katun tenun rapat untuk tunik & kemeja', isActive: true, createdAt: '2026-11-06T08:00:00+07:00' },
  { id: 'ft-linen-angel', code: 'LNAG', name: 'Linen Angel Rami', description: 'Serat tenun natural adem untuk blouse & kulot', isActive: true, createdAt: '2026-11-07T08:00:00+07:00' },
  { id: 'ft-shakila', code: 'SHKL', name: 'Shakila Twill Halus', description: 'Jatuh lembut mewah untuk abaya & gamis', isActive: true, createdAt: '2026-11-08T08:00:00+07:00' },
];

export const RICH_FABRIC_MOTIFS: FabricMotif[] = [
  { id: 'mtf-polka-navy', fabricTypeId: 'ft-rayon-twill', motifCode: 'MTF-RTWL-001', motifName: 'Polkadot Klasik', colorVariant: 'Deep Navy', photoUrl: RICH_MOTIF_SWATCHES['mtf-polka-navy'], minStockYards: 150, isActive: true, createdAt: '2026-11-10T08:00:00+07:00' },
  { id: 'mtf-floral-sage', fabricTypeId: 'ft-rayon-twill', motifCode: 'MTF-RTWL-002', motifName: 'Bunga Aster', colorVariant: 'Sage Green', photoUrl: RICH_MOTIF_SWATCHES['mtf-floral-sage'], minStockYards: 180, isActive: true, createdAt: '2026-11-10T08:30:00+07:00' },
  { id: 'mtf-salur-cream', fabricTypeId: 'ft-rayon-twill', motifCode: 'MTF-RTWL-003', motifName: 'Salur Harmoni', colorVariant: 'Warm Cream', photoUrl: RICH_MOTIF_SWATCHES['mtf-salur-cream'], minStockYards: 150, isActive: true, createdAt: '2026-11-11T08:00:00+07:00' },
  { id: 'mtf-paisley-terracotta', fabricTypeId: 'ft-rayon-twill', motifCode: 'MTF-RTWL-004', motifName: 'Etnik Paisley', colorVariant: 'Terracotta', photoUrl: RICH_MOTIF_SWATCHES['mtf-paisley-terracotta'], minStockYards: 120, isActive: true, createdAt: '2026-11-11T09:00:00+07:00' },
  { id: 'mtf-abstrak-olive', fabricTypeId: 'ft-rayon-twill', motifCode: 'MTF-RTWL-005', motifName: 'Abstrak Daun', colorVariant: 'Olive Drab', photoUrl: RICH_MOTIF_SWATCHES['mtf-abstrak-olive'], minStockYards: 120, isActive: true, createdAt: '2026-11-12T08:00:00+07:00' },
  { id: 'mtf-crinkle-mocha', fabricTypeId: 'ft-crinkle', motifCode: 'MTF-CRKL-001', motifName: 'Polos Airflow Mocha', colorVariant: 'Mocha Latte', photoUrl: RICH_MOTIF_SWATCHES['mtf-crinkle-mocha'], minStockYards: 160, isActive: true, createdAt: '2026-11-12T09:00:00+07:00' },
  { id: 'mtf-crinkle-hitam', fabricTypeId: 'ft-crinkle', motifCode: 'MTF-CRKL-002', motifName: 'Polos Airflow Hitam', colorVariant: 'Jet Black', photoUrl: RICH_MOTIF_SWATCHES['mtf-crinkle-hitam'], minStockYards: 200, isActive: true, createdAt: '2026-11-13T08:00:00+07:00' },
  { id: 'mtf-crinkle-dusty', fabricTypeId: 'ft-crinkle', motifCode: 'MTF-CRKL-003', motifName: 'Polos Airflow Dusty', colorVariant: 'Dusty Rose', photoUrl: RICH_MOTIF_SWATCHES['mtf-crinkle-dusty'], minStockYards: 140, isActive: true, createdAt: '2026-11-13T09:00:00+07:00' },
  { id: 'mtf-poplin-kotak', fabricTypeId: 'ft-poplin', motifCode: 'MTF-PPLN-001', motifName: 'Kotak Gingham', colorVariant: 'Navy White', photoUrl: RICH_MOTIF_SWATCHES['mtf-poplin-kotak'], minStockYards: 140, isActive: true, createdAt: '2026-11-14T08:00:00+07:00' },
  { id: 'mtf-poplin-salur', fabricTypeId: 'ft-poplin', motifCode: 'MTF-PPLN-002', motifName: 'Garis Kemeja', colorVariant: 'Sky Sand', photoUrl: RICH_MOTIF_SWATCHES['mtf-poplin-salur'], minStockYards: 120, isActive: true, createdAt: '2026-11-14T09:00:00+07:00' },
  { id: 'mtf-linen-oat', fabricTypeId: 'ft-linen-angel', motifCode: 'MTF-LNAG-001', motifName: 'Tenun Natural Oat', colorVariant: 'Warm Oat', photoUrl: RICH_MOTIF_SWATCHES['mtf-linen-oat'], minStockYards: 150, isActive: true, createdAt: '2026-11-15T08:00:00+07:00' },
  { id: 'mtf-linen-espresso', fabricTypeId: 'ft-linen-angel', motifCode: 'MTF-LNAG-002', motifName: 'Tenun Natural Kopi', colorVariant: 'Espresso', photoUrl: RICH_MOTIF_SWATCHES['mtf-linen-espresso'], minStockYards: 120, isActive: true, createdAt: '2026-11-15T09:00:00+07:00' },
  { id: 'mtf-shakila-champagne', fabricTypeId: 'ft-shakila', motifCode: 'MTF-SHKL-001', motifName: 'Polos Jatuh Champagne', colorVariant: 'Champagne Gold', photoUrl: RICH_MOTIF_SWATCHES['mtf-shakila-champagne'], minStockYards: 140, isActive: true, createdAt: '2026-11-16T08:00:00+07:00' },
  { id: 'mtf-shakila-emerald', fabricTypeId: 'ft-shakila', motifCode: 'MTF-SHKL-002', motifName: 'Polos Jatuh Cemara', colorVariant: 'Pine Green', photoUrl: RICH_MOTIF_SWATCHES['mtf-shakila-emerald'], minStockYards: 120, isActive: true, createdAt: '2026-11-16T09:00:00+07:00' },
];

export const RICH_FABRIC_ROLLS: FabricRoll[] = [
  // SPK-001 (completed): consumed + Stage-2 selesai_retur
  { id: 'r-k01', qrCode: 'ALR-R-001001', motifId: 'mtf-polka-navy', rollNumber: 1, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A1', yardInitial: 120, yardUsedInSpk: 120, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-001', receivedAt: '2026-11-16T08:00:00+07:00', scannedInAt: '2026-11-16T08:30:00+07:00', issuedAt: '2026-11-17T08:00:00+07:00' },
  { id: 'r-k02', qrCode: 'ALR-R-001002', motifId: 'mtf-polka-navy', rollNumber: 2, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'KARANTINA-01', yardInitial: 100, yardUsedInSpk: 30, yardReturned: 70, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'selesai_retur', spkId: 'spk-kaya-001', sjReturId: 'sjr-kaya-001', defectReason: 'Belang warna memanjang setelah gelar 30 yard', receivedAt: '2026-11-16T08:00:00+07:00', scannedInAt: '2026-11-16T08:30:00+07:00', issuedAt: '2026-11-17T08:00:00+07:00', returnedAt: '2026-11-17T11:30:00+07:00' },
  { id: 'r-k03', qrCode: 'ALR-R-001003', motifId: 'mtf-floral-sage', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-A2', yardInitial: 80, yardUsedInSpk: 80, yardReturned: 0, pricePerYardRp: 23000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-001', receivedAt: '2026-11-16T09:00:00+07:00', scannedInAt: '2026-11-16T09:30:00+07:00', issuedAt: '2026-11-17T08:15:00+07:00' },
  // SPK-002 (completed): consumed
  { id: 'r-k04', qrCode: 'ALR-R-001004', motifId: 'mtf-crinkle-mocha', rollNumber: 1, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-B1', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 24000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-002', receivedAt: '2026-11-20T08:00:00+07:00', scannedInAt: '2026-11-20T08:30:00+07:00', issuedAt: '2026-11-21T08:00:00+07:00' },
  // SPK-003 (partial_warehouse): consumed + Stage-1 dikirim_ke_supplier
  { id: 'r-k05', qrCode: 'ALR-R-001005', motifId: 'mtf-crinkle-hitam', rollNumber: 1, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'RAK-B2', yardInitial: 110, yardUsedInSpk: 110, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-003', receivedAt: '2026-11-28T08:00:00+07:00', scannedInAt: '2026-11-28T08:30:00+07:00', issuedAt: '2026-11-29T08:00:00+07:00' },
  { id: 'r-k06', qrCode: 'ALR-R-001006', motifId: 'mtf-crinkle-hitam', rollNumber: 2, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'KARANTINA-01', yardInitial: 100, yardUsedInSpk: 40, yardReturned: 60, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'dikirim_ke_supplier', spkId: 'spk-kaya-003', sjReturId: 'sjr-kaya-002', defectReason: 'Serat benang tertarik sepanjang 60 yard akhir', receivedAt: '2026-11-28T08:00:00+07:00', scannedInAt: '2026-11-28T08:30:00+07:00', issuedAt: '2026-11-29T08:00:00+07:00', returnedAt: '2026-11-29T13:20:00+07:00' },
  { id: 'r-k07', qrCode: 'ALR-R-001007', motifId: 'mtf-crinkle-dusty', rollNumber: 1, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'RAK-B2', yardInitial: 90, yardUsedInSpk: 90, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-003', receivedAt: '2026-11-28T09:00:00+07:00', scannedInAt: '2026-11-28T09:30:00+07:00', issuedAt: '2026-11-29T08:15:00+07:00' },
  // SPK-004 (partial_warehouse - steam pending_scan_in): consumed
  { id: 'r-k08', qrCode: 'ALR-R-001008', motifId: 'mtf-poplin-kotak', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C1', yardInitial: 100, yardUsedInSpk: 100, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'consumed_in_spk', spkId: 'spk-kaya-004', receivedAt: '2026-11-30T08:00:00+07:00', scannedInAt: '2026-11-30T08:30:00+07:00', issuedAt: '2026-12-01T08:00:00+07:00' },
  // SPK-005 (in_progress - Final QC): issued_to_cutting + Stage-0 karantina_retur WITH sjReturId
  { id: 'r-k09', qrCode: 'ALR-R-001009', motifId: 'mtf-shakila-champagne', rollNumber: 1, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'RAK-D1', yardInitial: 90, yardUsedInSpk: 90, yardReturned: 0, pricePerYardRp: 26000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-005', receivedAt: '2026-12-01T08:00:00+07:00', scannedInAt: '2026-12-01T08:30:00+07:00', issuedAt: '2026-12-02T08:00:00+07:00' },
  { id: 'r-k10', qrCode: 'ALR-R-001010', motifId: 'mtf-shakila-champagne', rollNumber: 2, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'KARANTINA-02', yardInitial: 80, yardUsedInSpk: 10, yardReturned: 70, pricePerYardRp: 26000, priceStatus: 'confirmed', status: 'karantina_retur', spkId: 'spk-kaya-005', sjReturId: 'sjr-kaya-003', defectReason: 'Bercak oli mesin tenun setelah potong 10 yard', receivedAt: '2026-12-01T08:00:00+07:00', scannedInAt: '2026-12-01T08:30:00+07:00', issuedAt: '2026-12-02T08:00:00+07:00', returnedAt: '2026-12-02T11:10:00+07:00' },
  // SPK-006 (in_progress - Buttoning): issued_to_cutting + karantina_retur WITHOUT sjReturId (#1)
  { id: 'r-k11', qrCode: 'ALR-R-001011', motifId: 'mtf-linen-oat', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C2', yardInitial: 85, yardUsedInSpk: 85, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-006', receivedAt: '2026-12-02T08:00:00+07:00', scannedInAt: '2026-12-02T08:30:00+07:00', issuedAt: '2026-12-03T08:00:00+07:00' },
  { id: 'r-k12', qrCode: 'ALR-R-001012', motifId: 'mtf-linen-oat', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'KARANTINA-02', yardInitial: 85, yardUsedInSpk: 15, yardReturned: 70, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'karantina_retur', spkId: 'spk-kaya-006', defectReason: 'Lebar kain menyempit 8 cm di tengah roll', receivedAt: '2026-12-02T08:00:00+07:00', scannedInAt: '2026-12-02T08:30:00+07:00', issuedAt: '2026-12-03T08:00:00+07:00', returnedAt: '2026-12-03T10:45:00+07:00' },
  // SPK-007 (in_progress - Sewing + staged cutting): 2 rolls issued_to_cutting
  { id: 'r-k13', qrCode: 'ALR-R-001013', motifId: 'mtf-salur-cream', rollNumber: 1, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A3', yardInitial: 80, yardUsedInSpk: 80, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-007', receivedAt: '2026-12-03T08:00:00+07:00', scannedInAt: '2026-12-03T08:30:00+07:00', issuedAt: '2026-12-04T08:00:00+07:00' },
  { id: 'r-k14', qrCode: 'ALR-R-001014', motifId: 'mtf-paisley-terracotta', rollNumber: 1, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A3', yardInitial: 80, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-007', receivedAt: '2026-12-03T08:00:00+07:00', scannedInAt: '2026-12-03T08:30:00+07:00', issuedAt: '2026-12-04T08:15:00+07:00' },
  // SPK-008 (cutting - Meja Gelar): 3 rolls issued_to_cutting + karantina_retur WITHOUT sjReturId (#2)
  { id: 'r-k15', qrCode: 'ALR-R-001015', motifId: 'mtf-poplin-salur', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C1', yardInitial: 80, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-008', receivedAt: '2026-12-04T08:00:00+07:00', scannedInAt: '2026-12-04T08:30:00+07:00', issuedAt: '2026-12-05T08:30:00+07:00' },
  { id: 'r-k16', qrCode: 'ALR-R-001016', motifId: 'mtf-poplin-salur', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C1', yardInitial: 80, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-008', receivedAt: '2026-12-04T08:00:00+07:00', scannedInAt: '2026-12-04T08:30:00+07:00', issuedAt: '2026-12-05T08:30:00+07:00' },
  { id: 'r-k17', qrCode: 'ALR-R-001017', motifId: 'mtf-abstrak-olive', rollNumber: 1, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A4', yardInitial: 80, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22500, priceStatus: 'confirmed', status: 'issued_to_cutting', spkId: 'spk-kaya-008', receivedAt: '2026-12-04T09:00:00+07:00', scannedInAt: '2026-12-04T09:30:00+07:00', issuedAt: '2026-12-05T08:45:00+07:00' },
  { id: 'r-k18', qrCode: 'ALR-R-001018', motifId: 'mtf-abstrak-olive', rollNumber: 2, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'KARANTINA-03', yardInitial: 90, yardUsedInSpk: 0, yardReturned: 90, pricePerYardRp: 22500, priceStatus: 'confirmed', status: 'karantina_retur', spkId: 'spk-kaya-008', defectReason: 'Lubang sobek berulang pada lipatan awal roll', receivedAt: '2026-12-04T09:00:00+07:00', scannedInAt: '2026-12-04T09:30:00+07:00', issuedAt: '2026-12-05T08:45:00+07:00', returnedAt: '2026-12-05T09:40:00+07:00' },
  // Warehouse in_stock rolls (11 rolls across racks, incl. priceCorrectionNote & 1 pending_finance)
  { id: 'r-k19', qrCode: 'ALR-R-001019', motifId: 'mtf-polka-navy', rollNumber: 3, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A1', yardInitial: 110, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-02T09:00:00+07:00', scannedInAt: '2026-12-02T09:30:00+07:00' },
  { id: 'r-k20', qrCode: 'ALR-R-001020', motifId: 'mtf-floral-sage', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-A2', yardInitial: 120, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 23000, priceStatus: 'confirmed', priceCorrectionNote: 'Revisi diskon faktur lot Desember', status: 'in_stock', receivedAt: '2026-12-02T10:00:00+07:00', scannedInAt: '2026-12-02T10:30:00+07:00' },
  { id: 'r-k21', qrCode: 'ALR-R-001021', motifId: 'mtf-salur-cream', rollNumber: 2, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-A3', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-03T08:00:00+07:00', scannedInAt: '2026-12-03T08:30:00+07:00' },
  { id: 'r-k22', qrCode: 'ALR-R-001022', motifId: 'mtf-crinkle-mocha', rollNumber: 2, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'RAK-B1', yardInitial: 180, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 24000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-03T10:00:00+07:00', scannedInAt: '2026-12-03T10:30:00+07:00' },
  { id: 'r-k23', qrCode: 'ALR-R-001023', motifId: 'mtf-crinkle-hitam', rollNumber: 3, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'RAK-B2', yardInitial: 140, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-03T11:00:00+07:00', scannedInAt: '2026-12-03T11:30:00+07:00' },
  { id: 'r-k24', qrCode: 'ALR-R-001024', motifId: 'mtf-poplin-kotak', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C1', yardInitial: 150, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-04T10:00:00+07:00', scannedInAt: '2026-12-04T10:30:00+07:00' },
  { id: 'r-k25', qrCode: 'ALR-R-001025', motifId: 'mtf-linen-oat', rollNumber: 3, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C2', yardInitial: 160, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-04T11:00:00+07:00', scannedInAt: '2026-12-04T11:30:00+07:00' },
  { id: 'r-k26', qrCode: 'ALR-R-001026', motifId: 'mtf-linen-espresso', rollNumber: 1, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C3', yardInitial: 95, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-04T13:00:00+07:00', scannedInAt: '2026-12-04T13:30:00+07:00' },
  { id: 'r-k27', qrCode: 'ALR-R-001027', motifId: 'mtf-linen-espresso', rollNumber: 2, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'RAK-C3', yardInitial: 95, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 27000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-04T13:00:00+07:00', scannedInAt: '2026-12-04T13:30:00+07:00' },
  { id: 'r-k28', qrCode: 'ALR-R-001028', motifId: 'mtf-shakila-emerald', rollNumber: 1, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'RAK-D2', yardInitial: 130, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 26000, priceStatus: 'confirmed', status: 'in_stock', receivedAt: '2026-12-05T09:00:00+07:00', scannedInAt: '2026-12-05T09:30:00+07:00' },
  { id: 'r-k29', qrCode: 'ALR-R-001029', motifId: 'mtf-shakila-champagne', rollNumber: 3, supplierName: 'PT Mulia Tenun Rancaekek', rackLocation: 'RAK-D1', yardInitial: 115, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 0, priceStatus: 'pending_finance', status: 'in_stock', receivedAt: '2026-12-05T14:00:00+07:00', scannedInAt: '2026-12-05T14:30:00+07:00' },
  // Pending Scan-In rolls at AREA-TERIMA (5 rolls, incl. 2 pending_finance)
  { id: 'r-k30', qrCode: 'ALR-R-001030', motifId: 'mtf-paisley-terracotta', rollNumber: 2, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'AREA-TERIMA', yardInitial: 105, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 22000, priceStatus: 'confirmed', status: 'pending_scan_in', receivedAt: '2026-12-06T07:30:00+07:00' },
  { id: 'r-k31', qrCode: 'ALR-R-001031', motifId: 'mtf-crinkle-dusty', rollNumber: 2, supplierName: 'PT Sandang Priangan Abadi', rackLocation: 'AREA-TERIMA', yardInitial: 100, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 25000, priceStatus: 'confirmed', status: 'pending_scan_in', receivedAt: '2026-12-06T07:45:00+07:00' },
  { id: 'r-k32', qrCode: 'ALR-R-001032', motifId: 'mtf-poplin-salur', rollNumber: 3, supplierName: 'CV Sinar Sandang Majalaya', rackLocation: 'AREA-TERIMA', yardInitial: 130, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 21000, priceStatus: 'confirmed', status: 'pending_scan_in', receivedAt: '2026-12-06T08:00:00+07:00' },
  { id: 'r-k33', qrCode: 'ALR-R-001033', motifId: 'mtf-abstrak-olive', rollNumber: 3, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'AREA-TERIMA', yardInitial: 95, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 0, priceStatus: 'pending_finance', status: 'pending_scan_in', receivedAt: '2026-12-06T08:15:00+07:00' },
  { id: 'r-k34', qrCode: 'ALR-R-001034', motifId: 'mtf-abstrak-olive', rollNumber: 4, supplierName: 'PT Tekstil Bandung Jaya', rackLocation: 'AREA-TERIMA', yardInitial: 98, yardUsedInSpk: 0, yardReturned: 0, pricePerYardRp: 0, priceStatus: 'pending_finance', status: 'pending_scan_in', receivedAt: '2026-12-06T08:15:00+07:00' },
];

export const RICH_SURAT_JALAN_RETURS: SuratJalanRetur[] = [
  {
    id: 'sjr-kaya-001',
    sjNumber: 'SJR-ALR-0001',
    supplierName: 'PT Tekstil Bandung Jaya',
    status: 'selesai_retur',
    settlementType: 'credit_note',
    settlementAmountRp: 1540000,
    rollIds: ['r-k02'],
    notes: 'Potong faktur tagihan November untuk 70 yard Polkadot belang',
    shippedAt: '2026-11-18T10:00:00+07:00',
    shippedBy: 'Dedi Kurniawan',
    settledAt: '2026-11-21T14:30:00+07:00',
    settledBy: 'Rina Rahmawati',
    createdAt: '2026-11-17T14:00:00+07:00',
  },
  {
    id: 'sjr-kaya-002',
    sjNumber: 'SJR-ALR-0002',
    supplierName: 'PT Sandang Priangan Abadi',
    status: 'dikirim_ke_supplier',
    settlementType: 'pending',
    settlementAmountRp: 1500000,
    rollIds: ['r-k06'],
    notes: 'Sudah diangkut armada supplier, menunggu konfirmasi nota kredit Finance',
    shippedAt: '2026-12-03T11:15:00+07:00',
    shippedBy: 'Dedi Kurniawan',
    createdAt: '2026-11-30T09:30:00+07:00',
  },
  {
    id: 'sjr-kaya-003',
    sjNumber: 'SJR-ALR-0003',
    supplierName: 'PT Mulia Tenun Rancaekek',
    status: 'karantina_retur',
    settlementType: 'pending',
    settlementAmountRp: 1820000,
    rollIds: ['r-k10'],
    notes: 'Menunggu jadwal jemput truk supplier dari Rancaekek',
    createdAt: '2026-12-02T15:00:00+07:00',
  },
];
