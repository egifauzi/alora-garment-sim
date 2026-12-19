export type CodeGlossaryGroup = 'qr' | 'dokumen' | 'master' | 'lokasi' | 'istilah';

export interface CodeGlossaryEntry {
  readonly code: string;
  readonly group: CodeGlossaryGroup;
  readonly meaning: string;
  readonly example: string;
  readonly requiresMultiWarehouse?: boolean;
}

export const CODE_GLOSSARY_GROUPS: ReadonlyArray<{ id: CodeGlossaryGroup; label: string; hint: string }> = [
  { id: 'qr', label: 'Kode QR di Label', hint: 'Dicetak di stiker lalu dipindai saat barang masuk, keluar, atau dikirim.' },
  { id: 'dokumen', label: 'Nomor Dokumen', hint: 'Nomor di kertas SPK, surat jalan, dan laporan.' },
  { id: 'master', label: 'Kode Data Master', hint: 'Kode model, motif, dan barang pendukung di daftar master.' },
  { id: 'lokasi', label: 'Kode Rak & Tempat', hint: 'Kode untuk menandai tempat fisik barang di gudang dan area produksi.' },
  { id: 'istilah', label: 'Singkatan Umum', hint: 'Istilah singkat yang sering muncul di layar dan laporan.' },
];

export const CODE_GLOSSARY: ReadonlyArray<CodeGlossaryEntry> = [
  { code: 'ALR', group: 'qr', meaning: 'Awalan kode QR resmi Alora Garment. Semua label QR yang dicetak sistem diawali ALR.', example: 'ALR-R-000123 adalah label sebuah roll kain.' },
  { code: 'ALR-R', group: 'qr', meaning: 'QR satu roll kain (R = Roll). Dibuat otomatis saat Admin Gudang menerima kain (GRN).', example: 'ALR-R-001001: roll nomor 1 motif Polka Navy dari kiriman supplier.' },
  { code: 'ALR-B', group: 'qr', meaning: 'QR satu batch barang jadi (B = Batch) yang lolos Final QC, dipindai saat masuk Gudang Jadi dan saat dikirim.', example: 'ALR-B-00012: 1 batch Melisa Oneset ukuran M Grade A isi 24 pcs.' },
  { code: 'ALR-U', group: 'qr', meaning: 'Satuan Barang Jadi / Polybag — 1 label QR unik per 1 potong baju (U = Unit). Dipakai saat Gudang Jadi menggunakan mode per pcs.', example: 'ALR-U-00012-01: 1 potong Melisa Oneset ukuran M Grade A di dalam polybag.' },
  { code: 'BP', group: 'istilah', meaning: 'Bojong Parang, gudang & pabrik utama Alora Garment. Dipakai sebagai awalan kode rak di sana.', example: 'BP-A1 berarti rak A1 di Bojong Parang.' },
  { code: 'SMB', group: 'istilah', meaning: 'Sambong, gudang kedua. Stok dipindah antar gudang memakai surat jalan transfer.', example: 'WH-SMB adalah kode gudang Sambong di pilihan lokasi.', requiresMultiWarehouse: true },
  { code: 'SJR', group: 'dokumen', meaning: 'Surat Jalan Retur: dokumen pengembalian roll kain cacat ke supplier. Dibuat Admin Gudang, lalu diselesaikan Admin Finance.', example: 'SJR-ALR-0001: 2 roll cacat dikirim balik ke supplier.' },
  { code: 'SJ-TRF', group: 'dokumen', meaning: 'Surat Jalan Transfer: dokumen pindah stok antar gudang. Kodenya bisa dipindai di penerima.', example: 'SJ-TRF dari Bojong Parang ke Sambong, 10 roll kain.', requiresMultiWarehouse: true },
  { code: 'SPK', group: 'dokumen', meaning: 'Surat Perintah Kerja: perintah produksi satu model dengan satu atau banyak motif. Dibuat Koordinator Produksi.', example: 'SPK-2612-001: Melisa Oneset, 3 motif, target 12 roll.' },
  { code: 'MDL', group: 'master', meaning: 'Kode Model pakaian di master (bentuk baju yang diproduksi).', example: 'MDL-MLS: Melisa Oneset Kancing. MDL-LLA: Lala Gamis Busui Resleting.' },
  { code: 'MTF', group: 'master', meaning: 'Kode Motif kain di master (corak/warna kain).', example: 'MTF-POLKA-NAVY: kain polka dasar navy.' },
  { code: 'ACC', group: 'master', meaning: 'Kode Aksesoris (kancing, resleting, benang, karet) di Aksesoris & Sparepart.', example: 'ACC-KNC-14: Kancing Kemeja 14 mm, stok minimum 500 pcs.' },
  { code: 'KEM', group: 'master', meaning: 'Kode barang Kemasan (hangtag, woven label, polybag, karung).', example: 'KEM-HTG-ALR: Hangtag Alora Garment.' },
  { code: 'SPR', group: 'master', meaning: 'Kode Sparepart mesin (jarum, oli, sekoci, pisau potong).', example: 'SPR-JRM-DB1: Jarum Mesin DBx1 #11.' },
  { code: 'REJ', group: 'istilah', meaning: 'Barang Reject dari Final QC: tidak layak jual dan tidak masuk stok Gudang Jadi. Dicatat di Area Reject.', example: 'REJ: 3 pcs baju sobek di jahitan bahu, disimpan di BP-REJECT-01.' },
  { code: 'FG', group: 'istilah', meaning: 'Finished Goods, yaitu barang jadi siap jual yang disimpan di Gudang Jadi.', example: 'Stok FG Grade A: 240 pcs. Grade B: 18 pcs dijual obral.' },
  { code: 'GRN', group: 'istilah', meaning: 'Goods Received Note: catatan terima kain dari supplier di Gudang Kain.', example: 'GRN 20 roll kain rayon dari supplier, kode R01 sampai R20.' },
  { code: 'R01', group: 'istilah', meaning: 'Nomor urut roll dalam satu penerimaan kain per motif. R01 adalah roll pertama.', example: 'Motif Polka Navy, Roll R01 sampai R12.' },
  { code: 'QC', group: 'istilah', meaning: 'Quality Control, pemeriksaan hasil jahit: Grade A (lolos), Grade B (cacat ringan), Rework (perbaiki), Reject.', example: 'Penjahit setor 50 pcs: 44 Grade A, 3 Grade B, 2 Rework, 1 Reject.' },
  { code: 'WIP', group: 'istilah', meaning: 'Work In Progress: barang yang masih dikerjakan di lantai produksi (belum jadi).', example: 'WIP 120 pcs: 80 pcs di penjahit, 40 pcs menunggu Final QC.' },
  { code: 'HPP', group: 'istilah', meaning: 'Harga Pokok Produksi: biaya dasar per pcs (kain, upah, aksesoris). Hanya tampil untuk Owner dan Admin Finance.', example: 'HPP Melisa Oneset per pcs dihitung dari harga kain + upah jahit + aksesoris.' },
  { code: 'BP-A1', group: 'lokasi', meaning: 'Rak kain di Bojong Parang. Pola: BP-(huruf lorong)(nomor rak).', example: 'Roll ALR-R-001001 disimpan di BP-A1.' },
  { code: 'BP-RETUR-01', group: 'lokasi', meaning: 'Rak Retur: tempat roll kain cacat menunggu dikirim balik ke supplier.', example: 'Roll cacat dari meja gelar ditaruh di BP-RETUR-01.' },
  { code: 'BP-REJECT-01', group: 'lokasi', meaning: 'Area Reject: tempat barang jadi Reject disimpan terpisah dari stok.', example: '3 pcs Reject Final QC disimpan di BP-REJECT-01.' },
  { code: 'BP-FG-A1', group: 'lokasi', meaning: 'Rak Gudang Jadi untuk barang Grade A siap jual.', example: 'Batch ALR-B-00012 dipindai masuk ke BP-FG-A1.' },
  { code: 'BP-FG-GRADE-B', group: 'lokasi', meaning: 'Rak khusus barang Grade B (stok obral), dipisah dari Grade A.', example: '18 pcs Grade B disimpan di BP-FG-GRADE-B.' },
  { code: 'BP-ACC-01', group: 'lokasi', meaning: 'Rak aksesoris dan kemasan di Bojong Parang.', example: 'Kancing dan benang disimpan di BP-ACC-01.' },
  { code: 'BP-PRT-01', group: 'lokasi', meaning: 'Rak sparepart mesin di Bojong Parang.', example: 'Jarum dan sekoci disimpan di BP-PRT-01.' },
];
