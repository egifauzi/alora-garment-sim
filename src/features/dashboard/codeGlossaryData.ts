export type CodeGlossaryGroup = 'qr' | 'dokumen' | 'master' | 'lokasi' | 'istilah' | 'operasional';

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
  { id: 'operasional', label: 'Istilah Produksi & Keuangan', hint: 'Kata sehari-hari di lantai produksi dan di laporan Finance, lengkap dengan contoh kasusnya.' },
];

export function glossaryEntryId(code: string): string {
  return `glossary-entry-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
}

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
  { code: 'Majun', group: 'operasional', meaning: 'Limbah perca kain yang lebih pendek dari 1 m. Ditimbang dalam kg dan boleh dijual pada tanggal bebas.', example: 'Selesai cutting SPK Melisa, perca 18 kg ditimbang lalu dijual ke pengepul hari Jumat.' },
  { code: 'Selisih Rp 0', group: 'operasional', meaning: 'Tanda hitungan nilai pabrik cocok. Istilah teknisnya Zero-Drift: total nilai bahan masuk selalu sama persis dengan jumlah nilai di rak + produksi + barang jadi + terkirim + retur.', example: 'Kain masuk Rp 10.000.000: Rp 4.000.000 di rak, Rp 3.000.000 di produksi, Rp 2.000.000 barang jadi, Rp 1.000.000 terkirim. Jumlahnya Rp 10.000.000 sehingga selisih Rp 0.' },
  { code: 'Cadangan Permak', group: 'operasional', meaning: 'Sisa kain layak lebih dari 1 m per motif yang disimpan untuk mengganti panel baju saat QC atau permak.', example: 'Sisa 2,5 m kain Polka Navy disimpan sebagai Cadangan Permak untuk mengganti lengan yang sobek.' },
  { code: 'Tindak Lanjut Reject', group: 'operasional', meaning: 'Keputusan nasib akhir baju gagal total (Reject). Dulu disebut Disposisi. Pilihannya: tetap di Area Reject, diambil penjahit, dialihkan ke majun atau BS, atau dimusnahkan.', example: '1 pcs Reject sobek obras: Tindak Lanjut dipilih Diambil Penjahit B, lalu Finance diingatkan saat koreksi upah.' },
  { code: 'Menunggu Nota', group: 'operasional', meaning: 'Kain atau aksesoris diterima fisik dulu tanpa harga agar produksi tidak macet. Admin Finance melengkapi harga saat nota resmi datang.', example: '3 roll Rayon datang pagi tanpa nota. Gudang tetap scan masuk, Finance isi harga sore hari.' },
  { code: 'All Size', group: 'operasional', meaning: 'Satu ukuran standar (One Size Fits All). Bukan campuran S sampai XL.', example: 'Model Gamis All Size: 1 pilihan ukuran saja, tidak dipecah S/M/L/XL.' },
  { code: 'MIX', group: 'operasional', meaning: 'Karung batch gabungan beberapa ukuran S sampai XL dalam satu kemasan.', example: 'Karung MIX isi 10 pcs S, 12 pcs M, 8 pcs L dalam 1 batch.' },
  { code: 'Grade A', group: 'operasional', meaning: 'Baju lolos QC mulus dan siap dijual normal.', example: 'Dari 50 pcs setoran, 44 pcs Grade A masuk rak BP-FG-A1.' },
  { code: 'Grade B', group: 'operasional', meaning: 'Baju cacat ringan atau habis bahan, dijual terpisah di rak obral.', example: '3 pcs jahitan kerah sedikit miring jadi Grade B dan disimpan di BP-FG-GRADE-B.' },
  { code: 'Rework', group: 'operasional', meaning: 'Baju salah jahit yang dikembalikan ke penjahit asal untuk diperbaiki tanpa upah ganda.', example: '2 pcs kerah meleset kembali ke Penjahit A; setelah diperbaiki 1 pcs naik Grade A dan 1 pcs turun Grade B.' },
  { code: 'CMT', group: 'operasional', meaning: 'Penjahit luar (maklon) yang menerima kuota potongan dan dibayar borongan.', example: 'CMT Pak Dedi menerima 120 pcs potongan dan dibayar sesuai pcs yang lolos QC.' },
  { code: 'COGS', group: 'operasional', meaning: 'HPP barang yang sudah terjual atau terkirim ke pembeli. Berbeda dari HPP stok yang masih di rak.', example: 'Kirim 30 pcs dengan HPP Rp 45.000 per pcs, maka COGS pengiriman itu Rp 1.350.000.' },
  { code: 'Stock Opname', group: 'operasional', meaning: 'Hitung fisik stok aksesoris atau sparepart untuk dicocokkan dengan catatan sistem.', example: 'Akhir bulan kancing 14 mm dihitung fisik 1.140 pcs; sistem 1.150 pcs, selisih 10 pcs dicatat sebagai penyesuaian.' },
  { code: 'Oper Garapan', group: 'operasional', meaning: 'Memindahkan sisa kuota baju yang belum QC dari satu penjahit ke penjahit lain tanpa merusak kuota cutting dan upah.', example: 'Penjahit A berhalangan, sisa 25 pcs belum QC dipindah ke Penjahit B. Total kuota tetap, upah sesuai bagian masing-masing.' },
  { code: 'Titik Kancing', group: 'operasional', meaning: 'Jumlah lubang dan pasang kancing per potong baju. Dasar tahap Kancing dan upahnya. Bila 0, tahap Kancing dilewati.', example: 'Melisa Oneset punya 6 titik kancing, jadi 120 pcs berarti 720 titik kancing dikerjakan.' },
];
