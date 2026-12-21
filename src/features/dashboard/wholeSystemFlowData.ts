export type GuideTabId = 'alur' | 'usecase' | 'peran' | 'kasus' | 'kamus';
export type PhaseFilter = 'semua' | 'hulu' | 'produksi' | 'hilir';
export type StagePhase = Exclude<PhaseFilter, 'semua'>;

// [num, phase, phaseLabel, title, actor, input, output, branch, process, receiver]
// PDF builder reads only the first 8 slots; process & receiver feed the 4-slot cause-and-effect cards.
export type StageRow = readonly [string, StagePhase, string, string, string, string, string, string, string, string];
// [role, canSeeRp, rpLabel, modules, scope]
export type RoleRow = readonly [string, boolean, string, string, string];
// [party, bridge, interaction, evidence]
export type NonUserRow = readonly [string, string, string, string];
// [num, tag, title, situation, steps, outcome]
export type CaseRow = readonly [string, string, string, string, readonly string[], string];
export type FlowNodeTone = 'stage' | 'external' | 'branch' | 'success' | 'warning' | 'danger' | 'support' | 'finance';
export type UcGroup = 'hulu' | 'produksi' | 'hilir' | 'keuangan';

export interface FlowSvgNode {
  id: string;
  stageNum: string;
  phase: StagePhase;
  tone: FlowNodeTone;
  badge: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  w: number;
  h: number;
  actorOverride?: string;
  inputOverride?: string;
  outputOverride?: string;
  ruleOverride?: string;
}

export interface FlowSvgEdge {
  id: string;
  from: string;
  to: string;
  path: string;
  tone: 'main' | 'success' | 'warning' | 'danger' | 'gold' | 'dashed';
  dashed?: boolean;
  label?: string;
  labelX?: number;
  labelY?: number;
}

export interface UcActor {
  id: string;
  kind: 'user' | 'non_user';
  name: string;
  pill: string;
  canSeeRp: boolean;
  subtitle: string;
  scope: string;
  input: string;
  output: string;
  evidence: string;
  y: number;
}

export interface UcCase {
  id: string;
  code: string;
  group: UcGroup;
  groupLabel: string;
  title: string;
  scope: string;
  input: string;
  output: string;
  evidence: string;
  y: number;
}

export type UcAccessType = 'input' | 'control' | 'monitor' | 'physical';

export interface UcLink {
  id: string;
  actorId: string;
  caseId: string;
  kind: 'user' | 'physical';
  accessType: UcAccessType;
  note?: string;
}

export interface UcAccessMeta {
  label: string;
  badge: string;
  hint: string;
  stroke: string;
  dash?: string;
  pillBg: string;
  pillText: string;
  pillBorder: string;
}

export const UC_ACCESS_META: Record<UcAccessType, UcAccessMeta> = {
  input: { label: 'Input / Kerjakan', badge: 'Input / Kerjakan', hint: 'Yang benar-benar mengisi dan mengerjakan data', stroke: '#0B1D3A', pillBg: '#0B1D3A', pillText: '#FFFFFF', pillBorder: '#0B1D3A' },
  control: { label: 'Kontrol / Pengaturan', badge: 'Kontrol / Sakelar', hint: 'Mengatur tarif, sakelar fitur, akun, dan akses', stroke: '#B5895A', pillBg: '#B5895A', pillText: '#0B1D3A', pillBorder: '#B5895A' },
  monitor: { label: 'Pantau Saja (Tanpa Input)', badge: 'Pantau Saja', hint: 'Hanya melihat, tidak mengisi data', stroke: '#526071', dash: '2.5 3.5', pillBg: '#FFFFFF', pillText: '#334155', pillBorder: '#526071' },
  physical: { label: 'Serah Terima Fisik (Tanpa Login)', badge: 'Serah Terima Fisik', hint: 'Mitra tanpa akun, barang berpindah tangan secara fisik', stroke: '#8C6A43', dash: '5 3.5', pillBg: '#F5F3EC', pillText: '#5E3F12', pillBorder: '#8C6A43' },
};

export const PHASE_FILTERS: ReadonlyArray<{ id: PhaseFilter; label: string }> = [
  { id: 'semua', label: 'Semua (12)' },
  { id: 'hulu', label: 'Hulu Kain (01-05)' },
  { id: 'produksi', label: 'Produksi & QC (06-10)' },
  { id: 'hilir', label: 'Hilir & Keuangan (11-12)' },
];

export const FLOW_STAGES: readonly StageRow[] = [
  ['01', 'hulu', 'Hulu Kain', 'Kedatangan Kain & GRN', 'Supplier (Tanpa Akun Login) -> Admin Gudang',
    'Supplier, bahan, motif, panjang yard/roll, harga beli atau status Menunggu Nota.', 'Data roll resmi beserta kode QR unik per roll (ALR-R-*).',
    'Jika nota belum datang, aktifkan Menunggu Nota agar kain tetap bisa diproses fisik sambil menunggu Finance.',
    'Sistem membuat 1 baris per roll (R01, R02, dst) dan menghitung nilai roll = yard x harga per yard. Bila Menunggu Nota, nilai roll ditahan dulu sampai Finance mengisi harga.',
    'Admin Gudang lanjut cetak label; Admin Finance menerima antrean Menunggu Nota.'],
  ['02', 'hulu', 'Hulu Kain', 'Cetak & Tempel Label Roll', 'Admin Gudang',
    'Daftar roll GRN dan 4 pilihan ukuran stiker thermal (50x30, 40x30, 60x40, 100x50 mm).', 'Stiker QR roll tercetak dan ditempel langsung pada ujung fisik setiap roll kain.',
    'Label bisa dicetak ulang kapan saja dari daftar roll jika stiker rusak atau lepas di rak.',
    'Sistem membuat kode ALR-R yang unik per roll dan menyesuaikan tata letak stiker dengan ukuran kertas yang dipilih. Tidak ada hitungan nilai di tahap ini.',
    'Admin Gudang menempel stiker lalu lanjut scan masuk rak.'],
  ['03', 'hulu', 'Hulu Kain', 'Scan Masuk Rak Gudang Kain', 'Admin Gudang (dan Admin Finance bila Menunggu Nota)',
    'Scan QR roll lewat kamera HP atau scanner USB lalu pilih lokasi rak (BP-A1 dst).', 'Status roll menjadi Di Rak dan siap dipakai SPK; Finance lengkapi harga jika Menunggu Nota.',
    'Roll yang belum di-scan masuk tetap berada di antrean scan agar lokasi rak fisik selalu akurat.',
    'Sistem mencocokkan QR dengan data roll, mengubah status menjadi Di Rak, dan menambahkan nilai roll ke pos aset kain di rak.',
    'Koordinator Produksi melihat stok rak untuk menerbitkan SPK; Admin Finance melihat roll yang masih Menunggu Nota.'],
  ['04', 'hulu', 'Hulu Kain', 'Terbit SPK Multi-Motif & Model', 'Koordinator Produksi',
    'Pilih model katalog, titik kancing, daftar motif kain, dan target roll per motif.', 'SPK aktif terbit dan langsung muncul di Monitor SPK Dashboard Admin Gudang.',
    'SPK mendukung banyak motif sekaligus dan target roll dapat disesuaikan selama seri aktif.',
    'Sistem memberi nomor SPK otomatis, menyimpan target roll per motif, dan mengunci aturan titik kancing dari Master Model.',
    'Admin Gudang melihat SPK di Monitor lalu menyiapkan roll; Admin Produksi menunggu roll di meja gelar.'],
  ['05', 'hulu', 'Hulu Kain', 'Scan Keluar ke Meja Gelar', 'Admin Gudang',
    'Pilih SPK tujuan lalu scan QR roll sesuai motif yang diminta SPK.', 'Status roll berubah ke Di Meja Cutting dan masuk nilai WIP produksi SPK.',
    'Roll cacat saat gelar masuk Rak Retur + Surat Jalan Retur; roll utuh lain bisa kembali ke rak 2 tahap, dialihkan ke SPK lain, atau ditahan di ruang produksi.',
    'Sistem memindahkan nilai roll dari rak ke WIP SPK. Yard cacat langsung dikeluarkan dari nilai aset (Rp 0), yard yang layak tetap menjadi nilai WIP.',
    'Admin Produksi menerima roll di meja gelar; roll cacat diterima Admin Gudang di Rak Retur.'],
  ['06', 'produksi', 'Produksi & QC', 'Gelar, Cutting, Permak & Majun', 'Admin Produksi',
    'Matriks hasil potong per motif & ukuran (All Size/S/M/L/XL), Cadangan Permak (m), limbah Majun (kg) + jual Majun.', 'Kuota pcs hasil potong terkunci per ukuran, Cadangan Permak tercatat, Majun siap dijual pada tanggal bebas.',
    'Aksesoris pendukung SPK (benang, resleting, kancing) dikeluarkan Admin Inventory sesuai kebutuhan.',
    'Sistem mengunci kuota pcs per motif dan ukuran dari matriks potong, mencatat kain sisa layak sebagai Cadangan Permak (m) dan limbah perca sebagai Majun (kg).',
    'Penjahit / CMT menerima potongan dari Admin Produksi; Majun dijual lewat catatan penjualan Majun.'],
  ['07', 'produksi', 'Produksi & QC', 'Bagi Garapan Jahit & Kancing', 'Admin Produksi -> Penjahit / CMT / Tukang Kancing (Tanpa Akun Login)',
    'Pembagian kuota pcs per penjahit, Oper Garapan bila perlu, dan catat kancing bila model punya titik kancing.', 'Progres garapan jahit & kancing terlacak per pekerja sebagai dasar perhitungan upah borongan.',
    'Jika model tanpa kancing (model tanpa titik kancing), tahap kancing dilewati otomatis.',
    'Sistem membagi kuota per penjahit dan menghitung sisa kuota. Saat Oper Garapan, sisa kuota pindah ke penjahit baru tanpa mengubah total kuota cutting.',
    'Penjahit / CMT menyetor hasil ke meja Final QC; Tukang Kancing menerima barang bila titik kancing lebih dari 0.'],
  ['08', 'produksi', 'Produksi & QC', 'Final QC per Pcs & Ukuran', 'Admin Produksi',
    'Barang jahit masuk fisik langsung ke QC tanpa scan; input per ukuran per penjahit: Grade A, Grade B, Rework, Reject.', 'Hasil sortir kualitas tercatat akurat per penjahit, motif, dan ukuran secara real-time.',
    'Grade A dan Grade B langsung membentuk batch QR siap gudang; Rework dan Reject dipisah ke jalur fisik khusus.',
    'Sistem menjumlah Grade A + Grade B + Rework + Reject per ukuran dan totalnya harus sama dengan setoran penjahit. Grade A dan B langsung dibuatkan Batch QR.',
    'Admin Produksi menyerahkan Grade A/B ke Uap & Packing; Rework kembali ke penjahit asal; Reject ke Area Reject.'],
  ['09', 'produksi', 'Produksi & QC', 'Label QR per Ukuran & Uap Fleksibel', 'Admin Produksi -> Bagian Uap & Packing (Tanpa Akun Login)',
    'Sistem langsung membuat 1 Batch QR per Ukuran & Grade dari Final QC lalu cetak label sekali klik.', 'Label ditempel di ikatan/polybag; uap fisik dilakukan fleksibel di lantai tanpa input ulang sistem.',
    'Grade B tetap boleh diuap secara fisik sesuai kebutuhan model tanpa larangan kaku maupun pencatatan ganda.',
    'Sistem membuat 1 Batch QR per ukuran dan grade berisi jumlah pcs hasil Final QC. Uap fisik tidak dihitung ulang di sistem.',
    'Bagian Uap & Packing mengemas lalu menyerahkan ke Admin Gudang untuk scan masuk.'],
  ['10', 'produksi', 'Produksi & QC', 'Siklus Rework & Area Reject Fisik', 'Admin Produksi & Admin Finance',
    'Rework kembali fisik ke penjahit (bukan stok, belum upah) lalu diperiksa ulang; Reject dicatat di BP-REJECT-01.', 'Rework lulus naik A / turun B / Reject tanpa bayar ganda; Reject tercatat lokasi fisik & status Tindak Lanjut Reject.',
    'Tindak Lanjut Reject (Diambil Penjahit / Majun-BS / dimusnahkan) memberi pengingat langsung ke Finance saat koreksi upah.',
    'Sistem memeriksa ulang Rework: naik A, turun B, atau jadi Reject, dengan total tetap sama seperti setoran awal sehingga tidak ada upah ganda. Reject ditandai lokasi fisik dan Tindak Lanjut Reject.',
    'Penjahit asal menerima Rework; Admin Finance menerima pengingat koreksi upah dari Reject.'],
  ['11', 'hilir', 'Hilir & Keuangan', 'Scan Masuk & Stok Gudang Jadi', 'Admin Gudang',
    'Scan QR batch/polybag masuk rak BP-FG-A1 atau BP-FG-GRADE-B.', 'Stok siap jual tersortir akurat per model, motif, ukuran, dan grade (mode per batch maupun per pcs).',
    'Riwayat setiap batch/unit dapat diperiksa langsung kapan saja lewat pindai QR cepat.',
    'Sistem menambah stok siap jual per model, motif, ukuran, dan grade, lalu memindahkan nilai HPP per pcs dari WIP ke barang jadi.',
    'Admin Gudang menyiapkan pengiriman; Admin Finance dan Owner melihat nilai barang jadi.'],
  ['12', 'hilir', 'Hilir & Keuangan', 'Pengiriman Marketplace/Grosir & Payroll Selisih Rp 0', 'Admin Gudang -> Marketplace/Grosir/Pasar (Tanpa Akun Login); Admin Finance & Owner',
    'Pengiriman stok keluar, koreksi Grade B/Reject, Payroll borongan periode fleksibel, dan Valuasi Aset.', 'Stok keluar tercatat, slip upah terbit akurat, dan Valuasi Aset menjaga hitung cocok Selisih Rp 0.',
    'Retur pelanggan masuk kembali lewat QC pemeriksaan ulang agar hanya unit layak yang kembali ke stok ready.',
    'Sistem mengubah stok yang keluar menjadi COGS, menghitung upah borongan sesuai periode, lalu mencocokkan nilai bahan masuk dengan jumlah rak + produksi + barang jadi + terkirim + retur sehingga Selisih Rp 0.',
    'Marketplace / Grosir / Pasar menerima barang; penjahit menerima slip upah; Owner menerima laporan Valuasi.'],
];

export const SYSTEM_ROLES: readonly RoleRow[] = [
  ['Owner', true, '100% Rp Terbuka', 'Semua Modul & Pengaturan', 'Valuasi aset, HPP/tarif, sakelar Gaji Borongan, kelola akun & akses tambahan. Hanya memantau pada aktivitas scan lantai (tanpa input).'],
  ['Admin Finance', true, '100% Rp Terbuka', 'Dashboard, Gudang Kain (Nota), Valuasi, Payroll', 'Lengkapi harga Menunggu Nota, tutup retur supplier, hitung COGS/HPP, koreksi Grade B/Reject, dan jalankan Payroll fleksibel.'],
  ['Koordinator Produksi', false, '0% Rp (Fisik Saja)', 'Dashboard, Perencanaan SPK, Monitor Gudang, Produksi & Aksesoris', 'Terbitkan SPK Multi-Motif, kelola Master Model fisik, pantau Min-Stock Alerts, dan kawal seluruh WIP fisik.'],
  ['Admin Gudang', false, '0% Rp (Fisik Saja)', 'Dashboard, Gudang Kain, Gudang Jadi (+ Aksesoris bila diberi akses tambahan)', 'Input GRN kain, cetak label 4 ukuran, Scan-In/Out, Surat Jalan Retur, Dual-Mode FG (per batch atau per pcs), dan kirim Marketplace/Grosir.'],
  ['Admin Produksi', false, '0% Rp (Fisik Saja)', 'Dashboard, Perencanaan SPK, Produksi & Final QC', 'Scan hasil gelar cacat, matriks cutting, permak, majun, bagi jahit/kancing, Final QC, siklus Rework, dan area reject.'],
  ['Admin Inventory', false, '0% Rp (Fisik Saja)', 'Dashboard, Aksesoris & Sparepart', 'Kelola masuk/keluar aksesoris & sparepart (SPK atau umum), retur dari SPK, serta Stock Opname.'],
];

export const NON_USER_PARTIES: readonly NonUserRow[] = [
  ['Supplier Kain & Aksesoris', 'Admin Gudang, Admin Inventory, Admin Finance', 'Mengirim roll kain/aksesoris, menerbitkan nota harga, menerima retur fisik cacat, atau mengirim pengganti lewat GRN baru.', 'Surat Jalan Datang, Nota Pembelian, Surat Jalan Retur A4.'],
  ['Penjahit / CMT / Tukang Kancing', 'Admin Produksi & Admin Finance', 'Menerima kuota potongan, menyetor hasil jahit langsung ke meja QC, memperbaiki Rework, dan menerima upah borongan.', 'Catatan Garapan SPK, Rekap Final QC, Slip Payroll.'],
  ['Bagian Uap & Packing', 'Admin Produksi -> Admin Gudang', 'Menerima barang lulus Final QC berlabel QR per ukuran & grade, menguap fleksibel, dan mengemas polybag tanpa login.', 'Stiker QR Batch per Ukuran & Grade untuk Scan-In Gudang Jadi.'],
  ['Marketplace / Grosir / Pasar', 'Admin Gudang (dan Admin Produksi bila retur)', 'Menerima pengiriman barang jadi dari Gudang Jadi serta mengirim retur pelanggan jika ada kendala kualitas.', 'Catatan Pengiriman Keluar & Form Retur Pelanggan.'],
];

export const FIELD_CASES: readonly CaseRow[] = [
  ['01', 'Selisih Rp 0', 'Roll Cacat di Meja Gelar -> Rak Retur & Pemotongan Nilai Aset',
    'SPK memakai 2 roll Polkadot Navy (masing-masing 80 yd x Rp 40.000/yd). Saat gelar Roll 1, 20 yd layak potong dan 60 yd belang pabrik. Roll 2 masih utuh.',
    ['Admin Produksi scan Roll 1: catat 60 yd cacat -> status Rak Retur, SPK otomatis Ditunda (Kain Cacat).', 'Roll 2 utuh dipilih Dikembalikan ke Rak lalu di-scan terima Admin Gudang (Serah Terima 2 Tahap) kembali ke BP-A1.', 'Gudang Kain kirim fisik 60 yd via Surat Jalan Retur; Finance tutup dokumen retur atau catat refund.'],
    '60 yd cacat (Rp 2.400.000) langsung keluar dari nilai aset buku (non-aset); 20 yd terpakai (Rp 800.000) masuk WIP SPK; Roll 2 (Rp 3.200.000) utuh di rak. Selisih Rp 0.'],
  ['02', 'Menunggu Nota', 'Harga Kain Menunggu Nota -> Pelunasan Finance Tanpa Tahan Produksi',
    '3 roll Rayon Twill (total 240 yd) datang pagi hari, namun nota harga resmi supplier baru tiba sore hari.',
    ['Admin Gudang input GRN dengan status Harga Menunggu Nota, cetak 3 stiker QR 50x30 mm, lalu scan masuk BP-B2.', 'Produksi tetap berjalan normal: SPK terbit dan kain langsung bisa di-scan keluar ke Meja Gelar.', 'Saat nota tiba (Rp 35.000/yd = Rp 8.400.000), Admin Finance melengkapi harga pada panel Menunggu Nota.'],
    'Valuasi stok rak dan HPP SPK yang memakai roll tersebut otomatis terkalkulasi ulang secara akurat dengan Selisih Rp 0.'],
  ['03', 'Siklus Rework', 'Rework 2 Pcs Size M -> 1 Grade A & 1 Grade B Tanpa Bayar Ganda',
    'Penjahit A menyetor 10 pcs Size M ke meja Final QC: 8 pcs Grade A mulus dan 2 pcs jahitan kerah meleset (Rework).',
    ['Admin Produksi input Final QC: 8 Grade A, 0 Grade B, 2 Rework, 0 Reject. Hanya 8 pcs Grade A masuk antrean FG & upah.', '2 pcs Rework kembali fisik ke Penjahit A (bukan stok FG, belum masuk upah; kain permak dicatat 0 m atau sesuai aktual).', 'Setelah diperbaiki, pemeriksaan ulang Rework mencatat 1 pcs naik Grade A dan 1 pcs turun Grade B.'],
    'Total akhir Penjahit A tepat 9 Grade A + 1 Grade B = 10 pcs tanpa upah ganda; label QR terbentuk rapi per ukuran & grade.'],
  ['04', 'Area Reject', 'Reject 1 Pcs Size XL -> Lokasi BP-REJECT-01 & Tindak Lanjut Reject',
    'Pada sortir Final QC Size XL Penjahit B, ditemukan 1 pcs sobek fatal pisau obras dan tidak dapat diperbaiki.',
    ['Admin Produksi mencatat 1 pcs Reject; unit otomatis tercatat pada lokasi fisik BP-REJECT-01 dan diblokir dari stok FG.', 'Tindak Lanjut Reject diperbarui: Diambil Penjahit, dialihkan ke Majun-BS, atau dimusnahkan.', 'Saat Payroll ditutup, banner koreksi Finance otomatis menampilkan pengingat 1 pcs Reject atas nama Penjahit B.'],
    'Unit reject tidak mungkin tercampur ke rak siap jual, posisi fisiknya jelas, dan potongan upah terverifikasi objektif.'],
  ['05', 'Uap Fleksibel', 'Uap Fisik Fleksibel di Lantai Tanpa Pencatatan Ganda',
    'Hasil Final QC menghasilkan 24 pcs Size L Grade A dan 4 pcs Size L Grade B yang keduanya tetap diuap sebelum dikemas.',
    ['Saat Final QC disimpan, sistem langsung membuat 1 Batch QR L-Grade A (24 pcs) dan 1 Batch QR L-Grade B (4 pcs).', 'Admin Produksi cetak stiker QR sekali klik lalu menyerahkan fisik ke Bagian Uap & Packing.', 'Bagian Uap & Packing menguap dan mengemas kedua grade sesuai kebutuhan lantai tanpa login atau input ulang di aplikasi.'],
    'Admin Gudang langsung men-scan masuk 2 batch tersebut ke rak BP-FG-A1 & BP-FG-GRADE-B. Cepat di lantai, nol kerja input ganda.'],
  ['06', 'Oper Garapan', 'Penjahit A Berhalangan -> Sisa Belum QC Pindah ke Penjahit B',
    'Penjahit A memegang kuota 40 pcs Size M. Sudah disetor dan lolos QC 15 pcs, sisa 25 pcs belum disetor, lalu Penjahit A berhalangan beberapa hari.',
    ['Admin Produksi memilih Oper Garapan dari Penjahit A ke Penjahit B dan mengisi 25 pcs (sisa yang belum QC saja).', 'Sistem memindahkan 25 pcs ke kuota Penjahit B; total kuota cutting Size M tetap 40 pcs dan 15 pcs milik Penjahit A tidak ikut berpindah.', 'Penjahit B menyetor ke meja Final QC; hasil QC tercatat atas nama Penjahit B untuk bagian 25 pcs.'],
    'Upah Penjahit A hanya dihitung dari 15 pcs miliknya, upah Penjahit B dari 25 pcs bagiannya. Tidak ada upah ganda dan tidak ada kuota yang hilang.'],
  ['07', 'Keluar Sebagian', 'Barang Jadi 60 Pcs, Diminta 30 Pcs Dulu: Per-Batch vs Per-Pcs',
    'Gudang Jadi memegang 60 pcs Size L Grade A. Pembeli grosir meminta 30 pcs dulu, sisanya dikirim minggu depan.',
    ['Mode Per-Batch: Admin Gudang memilih batch 60 pcs lalu memotong angka manual 30 pcs. Sisa 30 pcs tetap di rak dalam batch yang sama.', 'Mode Per-Pcs: Admin Gudang men-scan 30 polybag satu per satu. Setiap label unik (ALR-U) hanya bisa keluar sekali sehingga scan ganda ditolak.', 'Kiriman tercatat 30 pcs ke pembeli; sisa 30 pcs tetap siap jual di BP-FG-A1.'],
    'Per-Batch lebih cepat tetapi mengandalkan ketelitian angka manual; Per-Pcs lebih teliti karena tiap polybag punya QR sendiri. Stok keluar 30 pcs dan sisa 30 pcs, Selisih Rp 0.'],
  ['08', 'Retur Sisa SPK & Opname', 'Kancing & Benang Sisa SPK Kembali ke Gudang Aksesoris + Stock Opname',
    'SPK Melisa Oneset selesai. Dari 1.200 kancing yang dikeluarkan, terpakai 1.140 dan 60 sisa; benang sisa 3 cone masih utuh.',
    ['Admin Inventory mencatat Retur dari SPK: 60 kancing dan 3 cone benang kembali ke rak BP-ACC-01, dengan keterangan nomor SPK asal.', 'Pemakaian SPK otomatis berkurang menjadi 1.140 kancing, sehingga beban bahan SPK hanya dihitung dari yang benar-benar terpakai.', 'Akhir bulan Admin Inventory melakukan Stock Opname: hitung fisik rak dibandingkan catatan sistem, selisih (bila ada) dicatat sebagai penyesuaian beserta alasannya.'],
    'Stok aksesoris di rak sama dengan hitungan fisik, nilai aset aksesoris tetap cocok dengan catatan, dan total aset pabrik tetap Selisih Rp 0.'],
];

export const FLOW_SVG_NODES: readonly FlowSvgNode[] = [
  { id: 'fn-sup', stageNum: '01', phase: 'hulu', tone: 'external', badge: 'TANPA LOGIN', title: 'Supplier Kain', subtitle: 'Kirim roll, nota & retur', x: 34, y: 50, w: 166, h: 92, actorOverride: 'Supplier Kain & Aksesoris (Tanpa Akun Login)', inputOverride: 'Pesanan bahan/motif atau pengganti retur cacat.', outputOverride: 'Fisik roll kain, Surat Jalan Datang & Nota Pembelian.', ruleOverride: 'Mitra fisik tanpa akun login; serah terima dicatat penuh oleh Gudang & Finance.' },
  { id: 'fn-01', stageNum: '01', phase: 'hulu', tone: 'stage', badge: '01', title: 'GRN & Menunggu Nota', subtitle: 'Admin Gudang / Finance', x: 219, y: 50, w: 166, h: 92 },
  { id: 'fn-02', stageNum: '02', phase: 'hulu', tone: 'stage', badge: '02', title: 'Cetak QR (4 Ukuran)', subtitle: '50x30 s/d 100x50 mm', x: 404, y: 50, w: 166, h: 92 },
  { id: 'fn-03', stageNum: '03', phase: 'hulu', tone: 'stage', badge: '03', title: 'Scan Masuk Rak', subtitle: 'BP-A1 & antrean scan', x: 589, y: 50, w: 166, h: 92 },
  { id: 'fn-04', stageNum: '04', phase: 'hulu', tone: 'stage', badge: '04', title: 'SPK Multi-Motif', subtitle: 'Koordinator & Model', x: 774, y: 50, w: 166, h: 92 },
  { id: 'fn-05', stageNum: '05', phase: 'hulu', tone: 'stage', badge: '05', title: 'Scan Keluar Gelar', subtitle: 'Masuk Meja Cutting WIP', x: 959, y: 50, w: 166, h: 92 },
  { id: 'fn-06', stageNum: '06', phase: 'produksi', tone: 'stage', badge: '06', title: 'Gelar, Cutting, Permak & Majun', subtitle: 'Matriks size, permak (m), majun', x: 34, y: 224, w: 208, h: 82 },
  { id: 'fn-07', stageNum: '07', phase: 'produksi', tone: 'stage', badge: '07', title: 'Bagi Jahit, Oper & QC Proses', subtitle: 'Penjahit / CMT (Tanpa Login)', x: 298, y: 224, w: 214, h: 82 },
  { id: 'fn-knc', stageNum: '07', phase: 'produksi', tone: 'branch', badge: 'CABANG', title: 'Kancing (Titik > 0)', subtitle: 'Otomatis lewat bila 0', x: 568, y: 224, w: 194, h: 82, actorOverride: 'Admin Produksi -> Tukang Kancing (Tanpa Akun Login)', ruleOverride: 'Aktif hanya jika Master Model memiliki titik kancing; model tanpa kancing langsung ke Final QC.' },
  { id: 'fn-08', stageNum: '08', phase: 'produksi', tone: 'stage', badge: '08', title: 'Final QC per Ukuran', subtitle: 'Grade A, B, Rework & Reject (Tanpa Scan)', x: 818, y: 224, w: 307, h: 82 },
  { id: 'fn-cacat', stageNum: '05', phase: 'produksi', tone: 'danger', badge: 'CABANG', title: 'Roll Cacat -> Rak Retur', subtitle: 'SJ Retur Non-Aset (Rp 0)', x: 34, y: 360, w: 160, h: 80, actorOverride: 'Admin Produksi -> Admin Gudang -> Supplier', ruleOverride: 'Yard cacat langsung keluar dari aset buku (non-aset) dengan SJ Retur A4; menjaga Selisih Rp 0.' },
  { id: 'fn-utuh', stageNum: '05', phase: 'produksi', tone: 'warning', badge: 'CABANG', title: 'Roll Utuh -> Rak / Alih', subtitle: 'Kembali 2 Tahap / Alih SPK', x: 204, y: 360, w: 160, h: 80, actorOverride: 'Admin Produksi <-> Admin Gudang', ruleOverride: 'Roll sisa utuh bisa kembali ke rak via Serah Terima 2 Tahap, dialihkan ke SPK lain, atau ditahan di produksi.' },
  { id: 'fn-aks', stageNum: '06', phase: 'produksi', tone: 'support', badge: 'PARALEL', title: 'Aksesoris & Sparepart', subtitle: 'Admin Inventory -> SPK', x: 374, y: 360, w: 150, h: 80, actorOverride: 'Admin Inventory (atau Gudang via akses tambahan)', inputOverride: 'Permintaan benang, resleting, kancing per SPK atau umum.', outputOverride: 'Pemakaian tercatat pada HPP SPK + retur sisa ke stok aksesoris.', ruleOverride: 'Aksesoris sisa SPK dapat dikembalikan ke stok dan diaudit lewat Stock Opname.' },
  { id: 'fn-rework', stageNum: '10', phase: 'produksi', tone: 'warning', badge: 'LOOP QC', title: 'Rework -> Loop Balik', subtitle: 'Ke Penjahit (0 Upah Ganda)', x: 538, y: 360, w: 146, h: 80, ruleOverride: 'Kembali fisik ke penjahit (bukan stok FG, belum upah). Saat diperiksa ulang naik A / turun B / Reject tanpa bayar ganda.' },
  { id: 'fn-reject', stageNum: '10', phase: 'produksi', tone: 'danger', badge: 'REJECT', title: 'Reject -> Area Reject', subtitle: 'BP-REJECT-01 & Tindak Lanjut', x: 692, y: 360, w: 154, h: 80, ruleOverride: 'Diblokir dari rak FG; lokasi fisik & Tindak Lanjut Reject (Diambil Penjahit / Majun-BS / dimusnahkan) memberi pengingat koreksi upah Finance.' },
  { id: 'fn-gradea', stageNum: '08', phase: 'produksi', tone: 'success', badge: 'LULUS A', title: 'Grade A -> Batch QR', subtitle: 'Siap rak BP-FG-A1', x: 854, y: 360, w: 130, h: 80, ruleOverride: 'Otomatis membuat 1 Batch QR per Ukuran Grade A saat Final QC disimpan, masuk perhitungan upah penuh.' },
  { id: 'fn-gradeb', stageNum: '08', phase: 'produksi', tone: 'branch', badge: 'LULUS B', title: 'Grade B -> Batch QR', subtitle: 'Siap rak BP-FG-GRADE-B', x: 992, y: 360, w: 133, h: 80, ruleOverride: 'Membentuk Batch QR Grade B terpisah dengan catatan penyebab (kain/penjahit/rework) untuk evaluasi Finance.' },
  { id: 'fn-09', stageNum: '09', phase: 'hilir', tone: 'external', badge: '09', title: 'Batch QR per Ukuran & Uap Fleksibel', subtitle: 'Admin Produksi -> Uap & Packing (Tanpa Login)', x: 34, y: 536, w: 330, h: 80 },
  { id: 'fn-11', stageNum: '11', phase: 'hilir', tone: 'stage', badge: '11', title: 'Scan Masuk Gudang Jadi', subtitle: 'Admin Gudang (Mode Batch / Per-Pcs)', x: 414, y: 536, w: 330, h: 80 },
  { id: 'fn-12', stageNum: '12', phase: 'hilir', tone: 'external', badge: '12', title: 'Pengiriman Marketplace / Grosir', subtitle: 'Mitra Tanpa Login + Retur via QC Ulang', x: 794, y: 536, w: 331, h: 80 },
  { id: 'fn-fin-nota', stageNum: '03', phase: 'hilir', tone: 'finance', badge: 'FINANCE', title: 'Pelunasan Nota & Retur Supplier', subtitle: 'Harga Menunggu Nota & refund non-aset', x: 34, y: 698, w: 330, h: 66, actorOverride: 'Admin Finance & Owner (100% Rp)', ruleOverride: 'Melengkapi harga Menunggu Nota mengkalibrasi ulang valuasi rak dan HPP SPK secara otomatis.' },
  { id: 'fn-fin-pay', stageNum: '12', phase: 'hilir', tone: 'finance', badge: 'PAYROLL', title: 'Payroll Borongan (Sakelar Owner)', subtitle: 'Periode fleksibel, koreksi Grade B & Reject', x: 414, y: 698, w: 330, h: 66, actorOverride: 'Owner (Sakelar) & Admin Finance', ruleOverride: 'Periode payroll menerima tanggal bebas (WIB), otomatis menampilkan pengingat potongan Grade B & Reject.' },
  { id: 'fn-fin-val', stageNum: '12', phase: 'hilir', tone: 'finance', badge: 'SELISIH RP 0', title: 'Valuasi Aset & Selisih Rp 0', subtitle: 'Kain + WIP + FG + Aksesoris + Majun', x: 794, y: 698, w: 331, h: 66, actorOverride: 'Owner & Admin Finance (100% Rp)', ruleOverride: 'Setiap rupiah bahan masuk tercatat utuh di rak, WIP, barang jadi, COGS, atau non-aset sehingga hitung cocok Selisih Rp 0.' },
];

export const FLOW_SVG_EDGES: readonly FlowSvgEdge[] = [
  { id: 'fe-sup-01', from: 'fn-sup', to: 'fn-01', path: 'M 200 96 L 215 96', tone: 'dashed', dashed: true },
  { id: 'fe-01-02', from: 'fn-01', to: 'fn-02', path: 'M 385 96 L 400 96', tone: 'main' },
  { id: 'fe-02-03', from: 'fn-02', to: 'fn-03', path: 'M 570 96 L 585 96', tone: 'main' },
  { id: 'fe-03-04', from: 'fn-03', to: 'fn-04', path: 'M 755 96 L 770 96', tone: 'main' },
  { id: 'fe-04-05', from: 'fn-04', to: 'fn-05', path: 'M 940 96 L 955 96', tone: 'main' },
  { id: 'fe-05-06', from: 'fn-05', to: 'fn-06', path: 'M 1042 142 L 1042 176 L 138 176 L 138 220', tone: 'main', label: 'Roll masuk Meja Gelar', labelX: 590, labelY: 171 },
  { id: 'fe-06-07', from: 'fn-06', to: 'fn-07', path: 'M 242 265 L 294 265', tone: 'main' },
  { id: 'fe-07-knc', from: 'fn-07', to: 'fn-knc', path: 'M 512 265 L 564 265', tone: 'main' },
  { id: 'fe-knc-08', from: 'fn-knc', to: 'fn-08', path: 'M 762 265 L 814 265', tone: 'main' },
  { id: 'fe-06-cacat', from: 'fn-06', to: 'fn-cacat', path: 'M 114 306 L 114 356', tone: 'danger', label: 'Cacat', labelX: 138, labelY: 334 },
  { id: 'fe-06-utuh', from: 'fn-06', to: 'fn-utuh', path: 'M 190 306 L 190 332 L 284 332 L 284 356', tone: 'warning', label: 'Sisa utuh', labelX: 238, labelY: 326 },
  { id: 'fe-aks-07', from: 'fn-aks', to: 'fn-07', path: 'M 424 360 L 424 310', tone: 'dashed', dashed: true, label: 'Pasok SPK', labelX: 394, labelY: 342 },
  { id: 'fe-rw-07', from: 'fn-rework', to: 'fn-07', path: 'M 572 360 L 572 336 L 482 336 L 482 310', tone: 'warning', dashed: true, label: 'Loop 0 upah ganda', labelX: 528, labelY: 350 },
  { id: 'fe-08-rw', from: 'fn-08', to: 'fn-rework', path: 'M 971 306 L 971 322 L 638 322 L 638 356', tone: 'warning' },
  { id: 'fe-08-rj', from: 'fn-08', to: 'fn-reject', path: 'M 971 306 L 971 322 L 769 322 L 769 356', tone: 'danger' },
  { id: 'fe-08-ga', from: 'fn-08', to: 'fn-gradea', path: 'M 971 306 L 971 322 L 919 322 L 919 356', tone: 'success' },
  { id: 'fe-08-gb', from: 'fn-08', to: 'fn-gradeb', path: 'M 971 306 L 971 322 L 1058 322 L 1058 356', tone: 'gold' },
  { id: 'fe-ga-09', from: 'fn-gradea', to: 'fn-09', path: 'M 918 440 L 918 472 L 184 472 L 184 532', tone: 'success', label: 'Batch QR A & B ke Uap Fleksibel', labelX: 545, labelY: 467 },
  { id: 'fe-gb-09', from: 'fn-gradeb', to: 'fn-09', path: 'M 1059 440 L 1059 484 L 214 484 L 214 532', tone: 'gold' },
  { id: 'fe-09-11', from: 'fn-09', to: 'fn-11', path: 'M 364 576 L 410 576', tone: 'dashed', dashed: true },
  { id: 'fe-11-12', from: 'fn-11', to: 'fn-12', path: 'M 744 576 L 790 576', tone: 'main' },
  { id: 'fe-09-pay', from: 'fn-09', to: 'fn-fin-pay', path: 'M 280 616 L 280 647 L 540 647 L 540 694', tone: 'gold', dashed: true },
  { id: 'fe-11-val', from: 'fn-11', to: 'fn-fin-val', path: 'M 640 616 L 640 647 L 910 647 L 910 694', tone: 'gold', dashed: true },
  { id: 'fe-12-val', from: 'fn-12', to: 'fn-fin-val', path: 'M 959 616 L 959 694', tone: 'gold', dashed: true },
  { id: 'fe-fn-fp', from: 'fn-fin-nota', to: 'fn-fin-pay', path: 'M 364 731 L 410 731', tone: 'gold' },
  { id: 'fe-fp-fv', from: 'fn-fin-pay', to: 'fn-fin-val', path: 'M 744 731 L 790 731', tone: 'gold' },
];

export const UC_USER_ACTORS: readonly UcActor[] = [
  { id: 'uc-act-owner', kind: 'user', name: 'Owner', pill: '100% Rp', canSeeRp: true, subtitle: 'Valuasi, HPP, Sakelar Payroll & Akun', scope: 'Kontrol penuh valuasi, HPP/tarif, sakelar Payroll, akun & akses tambahan. Hanya memantau pada aktivitas scan lantai (tanpa input).', input: 'Laporan lintas divisi, tarif HPP & permintaan akses akun.', output: 'Keputusan tarif, aktivasi Payroll & izin akses tambahan.', evidence: 'Dashboard Eksekutif, Audit Log & Pengaturan Perusahaan.', y: 68 },
  { id: 'uc-act-fin', kind: 'user', name: 'Admin Finance', pill: '100% Rp', canSeeRp: true, subtitle: 'Menunggu Nota, Retur, COGS & Payroll', scope: 'Lengkapi harga Menunggu Nota, tutup retur supplier, hitung COGS/HPP, koreksi Grade B/Reject & jalankan Payroll.', input: 'Nota pembelian kain, SJ Retur A4, rekap QC & periode upah.', output: 'Harga roll lunas, penyelesaian retur, slip Payroll & valuasi Rp 0.', evidence: 'Panel Menunggu Nota, Rekap HPP, Slip Payroll A4.', y: 174 },
  { id: 'uc-act-koor', kind: 'user', name: 'Koordinator Produksi', pill: 'Fisik 0% Rp', canSeeRp: false, subtitle: 'SPK Multi-Motif, Model & Monitor WIP', scope: 'Terbitkan SPK Multi-Motif, kelola Master Model fisik, pantau Min-Stock Alerts & kawal seluruh WIP fisik.', input: 'Stok kain siap rak, katalog model & target produksi seri.', output: 'SPK aktif multi-motif, target roll & prioritas potong-jahit.', evidence: 'Dokumen SPK Aktif, Katalog Model & Monitor WIP.', y: 280 },
  { id: 'uc-act-gdg', kind: 'user', name: 'Admin Gudang', pill: 'Fisik 0% Rp', canSeeRp: false, subtitle: 'Kain, FG (+Inventory bila diberi akses tambahan)', scope: 'Input GRN, cetak QR 4 ukuran, Scan-In/Out, SJ Retur, FG per batch atau per pcs & kirim pasar. Bisa diberi akses tambahan Inventory.', input: 'Surat Jalan Datang, scan QR roll/batch & pesanan kirim.', output: 'Roll di rak, keluar ke gelar, stok FG siap jual & kiriman keluar.', evidence: 'Stiker QR 4 ukuran, SJ Retur A4 & Log Pengiriman FG.', y: 386 },
  { id: 'uc-act-prod', kind: 'user', name: 'Admin Produksi', pill: 'Fisik 0% Rp', canSeeRp: false, subtitle: 'Gelar, Cutting, Jahit, QC & Area Reject', scope: 'Scan roll cacat gelar, matriks cutting, permak, majun, bagi jahit/kancing, Final QC ukuran, Rework & Reject.', input: 'Roll di meja gelar, setor hasil jahit & pemeriksaan ulang Rework.', output: 'Kuota potong, progres garapan, Batch QR A/B & data Area Reject.', evidence: 'Matriks Cutting, Rekap Final QC & Label Batch QR.', y: 492 },
  { id: 'uc-act-inv', kind: 'user', name: 'Admin Inventory', pill: 'Fisik 0% Rp', canSeeRp: false, subtitle: 'Aksesoris, Sparepart & Stock Opname', scope: 'Kelola masuk/keluar aksesoris & sparepart (SPK atau umum), retur sisa dari SPK & Stock Opname.', input: 'Kedatangan aksesoris, permintaan SPK & hasil hitung fisik opname.', output: 'Stok aksesoris akurat, pemakaian SPK & penyesuaian opname.', evidence: 'Kartu Stok Aksesoris & Berita Acara Stock Opname.', y: 598 },
];

export const UC_CASES: readonly UcCase[] = [
  { id: 'uc-01', code: 'UC-01', group: 'hulu', groupLabel: 'Hulu', title: 'GRN Kain, Cetak QR 4 Ukuran & Scan Rak', scope: 'Penerimaan roll baru (harga langsung / Menunggu Nota), cetak QR thermal & penempatan rak.', input: 'Data roll GRN & hasil pindai QR ke BP-A1 dst.', output: 'Roll berstatus Di Rak siap SPK & antrean nota Finance.', evidence: 'Surat Jalan Datang & Stiker QR Roll.', y: 74 },
  { id: 'uc-02', code: 'UC-02', group: 'hulu', groupLabel: 'Hulu', title: 'SPK Multi-Motif & Master Model Fisik', scope: 'Penerbitan seri produksi banyak motif sekaligus dengan aturan titik kancing & target roll.', input: 'Katalog model, titik kancing & daftar motif kain.', output: 'SPK aktif muncul langsung di Monitor Gudang.', evidence: 'Daftar SPK Aktif & Kartu Master Model.', y: 136 },
  { id: 'uc-03', code: 'UC-03', group: 'hulu', groupLabel: 'Hulu', title: 'Aksesoris, Sparepart, Retur SPK & Opname', scope: 'Pemasukan & pengeluaran aksesoris ke SPK/umum, retur sisa SPK serta Stock Opname berkala.', input: 'Permintaan SPK, nota pasok aksesoris & hitung fisik.', output: 'Mutasi stok aksesoris & beban material SPK akurat.', evidence: 'Log Mutasi Aksesoris & Rekap Stock Opname.', y: 198 },
  { id: 'uc-04', code: 'UC-04', group: 'produksi', groupLabel: 'Produksi', title: 'Gelar, Retur Roll Cacat, Cutting & Majun', scope: 'Scan keluar gelar, cabang Roll Cacat -> Rak Retur, Roll Utuh balik 2 tahap, cutting, permak & majun.', input: 'Scan roll SPK, yard cacat, matriks ukuran & berat majun.', output: 'Kuota pcs terkunci, SJ Retur non-aset & catatan majun.', evidence: 'Matriks Potong & Surat Jalan Retur A4.', y: 260 },
  { id: 'uc-05', code: 'UC-05', group: 'produksi', groupLabel: 'Produksi', title: 'Bagi Garapan Jahit, Oper & Proses Kancing', scope: 'Distribusi kuota jahit ke penjahit/CMT, oper garapan antar pekerja & tahap kancing bila titik > 0.', input: 'Kuota hasil potong per motif/ukuran & nama pekerja.', output: 'Progres garapan jahit & kancing per pekerja.', evidence: 'Catatan Pembagian Garapan SPK.', y: 322 },
  { id: 'uc-06', code: 'UC-06', group: 'produksi', groupLabel: 'Produksi', title: 'Final QC Ukuran, Loop Rework & Area Reject', scope: 'Sortir Grade A, Grade B, Rework (tanpa upah ganda) & Reject ke lokasi fisik BP-REJECT-01.', input: 'Setoran fisik jahit per ukuran (tanpa scan awal).', output: 'Batch QR A/B otomatis, antrean Rework & Tindak Lanjut Reject.', evidence: 'Rekap Final QC & Kartu Area Reject.', y: 384 },
  { id: 'uc-07', code: 'UC-07', group: 'hilir', groupLabel: 'Hilir', title: 'Batch QR FG, Uap Fleksibel & Scan Gudang Jadi', scope: 'Cetak label QR sekali klik dari QC, uap/kemas fleksibel lantai & scan masuk rak FG (per batch atau per pcs).', input: 'Batch QR per Ukuran & Grade hasil Final QC.', output: 'Stok FG siap jual di BP-FG-A1 & BP-FG-GRADE-B.', evidence: 'Stiker QR Batch/Unit & Log Scan-In FG.', y: 446 },
  { id: 'uc-08', code: 'UC-08', group: 'hilir', groupLabel: 'Hilir', title: 'Pengiriman Marketplace/Grosir & Retur Pelanggan', scope: 'Pengeluaran stok siap jual ke kanal distribusi serta penerimaan retur pelanggan via pemeriksaan QC.', input: 'Pesanan keluar FG & barang retur pelanggan.', output: 'Stok keluar tercatat & retur layak kembali ke rak.', evidence: 'Catatan Pengiriman Keluar & Form Retur.', y: 508 },
  { id: 'uc-09', code: 'UC-09', group: 'keuangan', groupLabel: 'Keuangan', title: 'Pelunasan Menunggu Nota, COGS & Payroll Fleksibel', scope: 'Input harga nota tertunda, tutup retur supplier, koreksi Grade B/Reject & Payroll periode bebas.', input: 'Nota supplier, rekap QC pekerja & sakelar Payroll Owner.', output: 'HPP terkalkulasi ulang & Slip Payroll borongan A4.', evidence: 'Slip Payroll A4 & Laporan COGS/Retur.', y: 570 },
  { id: 'uc-10', code: 'UC-10', group: 'keuangan', groupLabel: 'Keuangan', title: 'Valuasi Selisih Rp 0, Tarif & Kelola Akun', scope: 'Hitung cocok seluruh pos aset pabrik Selisih Rp 0, pengaturan tarif HPP, sakelar Payroll & akses tambahan.', input: 'Seluruh transaksi fisik & keuangan lintas modul.', output: 'Neraca hitung cocok Selisih Rp 0 & hak akses terkelola.', evidence: 'Laporan Valuasi Aset & Log Audit.', y: 632 },
];

export const UC_NON_USER_ACTORS: readonly UcActor[] = [
  { id: 'uc-ext-sup', kind: 'non_user', name: 'Supplier Kain & Aksesoris', pill: 'Tanpa Login', canSeeRp: false, subtitle: 'Kirim roll, nota & terima retur', scope: 'Mitra pasokan hulu tanpa login; mengirim roll/aksesoris, nota resmi & menerima retur fisik cacat.', input: 'Pesanan kain/aksesoris & Surat Jalan Retur A4.', output: 'Fisik roll/aksesoris, nota harga & pengganti GRN baru.', evidence: 'Surat Jalan Datang, Nota Pembelian, SJ Retur A4.', y: 92 },
  { id: 'uc-ext-jht', kind: 'non_user', name: 'Penjahit / CMT / Kancing', pill: 'Tanpa Login', canSeeRp: false, subtitle: 'Garapan jahit, kancing & rework', scope: 'Pekerja borongan tanpa login; menerima potongan, setor hasil ke meja QC, perbaiki Rework & terima upah.', input: 'Kuota potongan, komponen kancing & unit Rework fisik.', output: 'Pakaian jadi siap QC & perbaikan Rework tanpa upah ganda.', evidence: 'Catatan Garapan SPK, Rekap QC & Slip Payroll.', y: 266 },
  { id: 'uc-ext-uap', kind: 'non_user', name: 'Bagian Uap & Packing', pill: 'Tanpa Login', canSeeRp: false, subtitle: 'Uap fleksibel & kemas polybag QR', scope: 'Tim finishing lantai tanpa login; menguap Grade A maupun Grade B secara fleksibel & mengemas polybag.', input: 'Barang lulus Final QC berlabel QR per ukuran & grade.', output: 'Ikatan/polybag rapi siap di-scan masuk Admin Gudang.', evidence: 'Stiker QR Batch per Ukuran & Grade.', y: 430 },
  { id: 'uc-ext-mkt', kind: 'non_user', name: 'Marketplace / Grosir / Pasar', pill: 'Tanpa Login', canSeeRp: false, subtitle: 'Terima kiriman FG & kirim retur', scope: 'Kanal penjualan fisik/daring tanpa login; menerima pengiriman stok FG & mengirim retur kendala kualitas.', input: 'Paket pengiriman stok FG dari Gudang Jadi.', output: 'Konfirmasi penerimaan barang atau retur pelanggan.', evidence: 'Catatan Pengiriman Keluar & Form Retur Pelanggan.', y: 568 },
];

export const UC_LINKS: readonly UcLink[] = [
  { id: 'ul-ow-10', actorId: 'uc-act-owner', caseId: 'uc-10', kind: 'user', accessType: 'control', note: 'Atur Tarif, Kelola Akun & Pantau Aset' },
  { id: 'ul-ow-09', actorId: 'uc-act-owner', caseId: 'uc-09', kind: 'user', accessType: 'control', note: 'Sakelar Payroll & Pantau' },
  { id: 'ul-ow-02', actorId: 'uc-act-owner', caseId: 'uc-02', kind: 'user', accessType: 'monitor', note: 'Pantau SPK & Tarif HPP - Bukan Input' },
  { id: 'ul-fn-01', actorId: 'uc-act-fin', caseId: 'uc-01', kind: 'user', accessType: 'input', note: 'Isi Harga Menunggu Nota' },
  { id: 'ul-fn-04', actorId: 'uc-act-fin', caseId: 'uc-04', kind: 'user', accessType: 'input', note: 'Tutup Surat Jalan Retur' },
  { id: 'ul-fn-06', actorId: 'uc-act-fin', caseId: 'uc-06', kind: 'user', accessType: 'monitor', note: 'Pantau Grade B & Reject' },
  { id: 'ul-fn-09', actorId: 'uc-act-fin', caseId: 'uc-09', kind: 'user', accessType: 'input', note: 'Pelunasan Nota, HPP & Payroll' },
  { id: 'ul-fn-10', actorId: 'uc-act-fin', caseId: 'uc-10', kind: 'user', accessType: 'monitor', note: 'Pantau Valuasi Selisih Rp 0' },
  { id: 'ul-kr-02', actorId: 'uc-act-koor', caseId: 'uc-02', kind: 'user', accessType: 'input', note: 'Buat SPK & Master Model' },
  { id: 'ul-kr-04', actorId: 'uc-act-koor', caseId: 'uc-04', kind: 'user', accessType: 'monitor', note: 'Pantau WIP Fisik' },
  { id: 'ul-kr-05', actorId: 'uc-act-koor', caseId: 'uc-05', kind: 'user', accessType: 'monitor', note: 'Pantau WIP Fisik' },
  { id: 'ul-kr-07', actorId: 'uc-act-koor', caseId: 'uc-07', kind: 'user', accessType: 'monitor', note: 'Pantau WIP Fisik' },
  { id: 'ul-gd-01', actorId: 'uc-act-gdg', caseId: 'uc-01', kind: 'user', accessType: 'input' },
  { id: 'ul-gd-03', actorId: 'uc-act-gdg', caseId: 'uc-03', kind: 'user', accessType: 'input', note: 'via akses tambahan' },
  { id: 'ul-gd-04', actorId: 'uc-act-gdg', caseId: 'uc-04', kind: 'user', accessType: 'input', note: 'Scan Keluar & Terima Balik Rak' },
  { id: 'ul-gd-07', actorId: 'uc-act-gdg', caseId: 'uc-07', kind: 'user', accessType: 'input' },
  { id: 'ul-gd-08', actorId: 'uc-act-gdg', caseId: 'uc-08', kind: 'user', accessType: 'input' },
  { id: 'ul-pr-04', actorId: 'uc-act-prod', caseId: 'uc-04', kind: 'user', accessType: 'input' },
  { id: 'ul-pr-05', actorId: 'uc-act-prod', caseId: 'uc-05', kind: 'user', accessType: 'input' },
  { id: 'ul-pr-06', actorId: 'uc-act-prod', caseId: 'uc-06', kind: 'user', accessType: 'input' },
  { id: 'ul-pr-07', actorId: 'uc-act-prod', caseId: 'uc-07', kind: 'user', accessType: 'input', note: 'Cetak Batch QR' },
  { id: 'ul-in-03', actorId: 'uc-act-inv', caseId: 'uc-03', kind: 'user', accessType: 'input' },
  { id: 'pl-sup-01', actorId: 'uc-ext-sup', caseId: 'uc-01', kind: 'physical', accessType: 'physical' },
  { id: 'pl-sup-03', actorId: 'uc-ext-sup', caseId: 'uc-03', kind: 'physical', accessType: 'physical' },
  { id: 'pl-sup-04', actorId: 'uc-ext-sup', caseId: 'uc-04', kind: 'physical', accessType: 'physical' },
  { id: 'pl-jht-05', actorId: 'uc-ext-jht', caseId: 'uc-05', kind: 'physical', accessType: 'physical' },
  { id: 'pl-jht-06', actorId: 'uc-ext-jht', caseId: 'uc-06', kind: 'physical', accessType: 'physical' },
  { id: 'pl-jht-09', actorId: 'uc-ext-jht', caseId: 'uc-09', kind: 'physical', accessType: 'physical' },
  { id: 'pl-uap-07', actorId: 'uc-ext-uap', caseId: 'uc-07', kind: 'physical', accessType: 'physical' },
  { id: 'pl-mkt-08', actorId: 'uc-ext-mkt', caseId: 'uc-08', kind: 'physical', accessType: 'physical' },
];
