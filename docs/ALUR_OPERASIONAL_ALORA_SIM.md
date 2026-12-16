# Panduan Alur Sistem Lengkap Alora Garment SIM (Hulu ke Hilir)

**Entitas:** Alora Garment (Tasikmalaya, Jawa Barat)  
**Zona Waktu Resmi:** WIB (`Asia/Jakarta`, UTC+7)  
**Prinsip Utama:** Fisik Lapangan = Catatan Sistem | Privasi 6 Peran | Buku Besar Zero-Leak (`Selisih Rp 0`)

Dokumen ini memetakan keseluruhan alur operasional **Alora Garment SIM** dari kedatangan roll kain dari supplier sampai barang jadi terkirim ke Marketplace/Grosir/Pasar, lengkap dengan diagram visual, rincian 12 tahap, pemisahan **6 Pengguna Sistem** vs **4 Pihak Non-Pengguna**, dan **5 Skenario Kasus Lapangan** beserta rekonsiliasi angka.

> Panduan ringkas interaktif juga tersedia langsung di dalam aplikasi (Dashboard -> kartu **Peta Pergerakan Fisik Bahan hingga Barang Jadi** -> tombol **Panduan Alur Lengkap**) dan dapat dibuka oleh semua 6 peran dalam 1 klik.

---

## 1. Diagram Alur Visual Lengkap (Supplier hingga Marketplace)

```mermaid
flowchart TD
    SUP["Supplier Kain & Aksesoris (Non-User)"] --> S01["01. Kedatangan Kain & GRN (Admin Gudang)"]
    S01 --> S01N{"Nota Harga Sudah Ada?"}
    S01N -- "Ya (Harga Terisi)" --> S02["02. Cetak & Tempel Label QR Roll (50x30 / 40x30 / 60x40 / 100x50 mm)"]
    S01N -- "Belum (Menunggu Nota)" --> S02
    S01N -- "Nota Menyusul" --> FIN_NOTA["Admin Finance Lengkapi Harga Menunggu Nota"]
    FIN_NOTA -. "Update Valuasi & HPP Otomatis" .-> S12

    S02 --> S03["03. Scan Masuk Rak Gudang Kain (Status: Di Rak / RAK-A1)"]
    S03 --> S04["04. Terbit SPK Multi-Motif & Model (Koordinator Produksi)"]
    S04 --> S05["05. Scan Keluar Roll ke Meja Gelar (Admin Gudang -> Di Meja Cutting)"]

    S05 --> CACAT{"Roll Cacat Pabrik Saat Gelar?"}
    CACAT -- "Ya (Scan Hasil Gelar)" --> KAR_RET["Karantina Retur & Surat Jalan Retur (Nilai Cacat Keluar Buku K-14)"]
    KAR_RET --> SPK_PAUSE["SPK Ditunda (Kain Cacat) + Opsi Roll Utuh Lain: Kembali Rak 2 Tahap / Alihkan / Tahan"]
    KAR_RET --> FIN_RET["Finance Tutup Retur Fisik / Catat Refund (Roll Pengganti Masuk via GRN Baru)"]

    CACAT -- "Tidak (Layak Potong)" --> S06["06. Gelar, Cutting Matriks Ukuran, Cadangan Permak & Limbah Majun (Admin Produksi)"]
    AKS["Admin Inventory: Keluar Aksesoris & Sparepart untuk SPK"] -. "Dukung Biaya & Material SPK" .-> S06

    S06 --> S07["07. Bagi Garapan Jahit & Kancing (Admin Produksi -> Penjahit / CMT / Tukang Kancing [Non-User])"]
    S07 --> BTN{"Model Pakai Kancing (titik_kancing > 0)?"}
    BTN -- "Ya" --> BTN_LOG["Catat Proses Kancing per Pekerja"]
    BTN -- "Tidak (0 Titik)" --> S08
    BTN_LOG --> S08["08. Final QC per Pcs & Ukuran (Barang Masuk Fisik Langsung Tanpa Scan)"]

    S08 --> QC_A["Grade A & Grade B"]
    S08 --> QC_RW["Rework (Bukan Stok, Belum Upah)"]
    S08 --> QC_RJ["Reject (Lokasi Fisik: KARANTINA-REJECT)"]

    QC_A --> S09["09. Otomatis 1 Batch QR per Ukuran & Grade + Uap/Packing Fleksibel (Non-User, Tanpa Double-Entry)"]
    QC_RW --> S10A["10A. Siklus Rework: Kembali Fisik ke Penjahit -> Periksa Ulang (Naik A / Turun B / Reject Tanpa Bayar Ganda)"]
    S10A -- "Lulus A / B" --> S09
    S10A -- "Gagal Total" --> QC_RJ

    QC_RJ --> S10B["10B. Karantina Reject Fisik -> Disposisi: Diambil Penjahit / Majun-BS + Pengingat Potongan Upah"]
    S10B -. "Banner Koreksi Payroll" .-> S12

    S09 --> S11["11. Scan Masuk & Stok Gudang Jadi (Admin Gudang: FG-A1 / FG-GRADE-B, Mode batch / per_pcs)"]
    S11 --> S12["12. Pengiriman ke Marketplace / Grosir / Pasar (Non-User) + Payroll Fleksibel & Valuasi Zero-Leak (Selisih Rp 0)"]
    S12 -. "Bila Ada Retur Pelanggan" .-> RET_CUST["QC Retur Pelanggan -> Kembali Ready / Perbaikan / Reject"]
```

---

## 2. Rincian Operasional 12 Tahap (Hulu hingga Hilir)

### Fase A: Hulu Kain & Perencanaan SPK (Tahap 01 sampai 05)

#### 01. Kedatangan Kain & GRN
- **Pelaku:** Supplier Kain (Non-User) -> **Admin Gudang**
- **Modul Aplikasi:** `Gudang Kain -> Stok Masuk & GRN`
- **Input:** Nama supplier, jenis bahan, motif (baru atau repeat order), jumlah roll, panjang `yard` per roll, serta harga beli per yard (atau centang status **Menunggu Nota**).
- **Output:** Record roll kain resmi dengan kode QR unik per roll (`ALR-R-*`) dan status awal menunggu scan masuk rak.
- **Cabang / Kemungkinan:**
  - Bila nota fisik dari supplier belum tiba saat truk datang, Admin Gudang mengaktifkan **Menunggu Nota**. Kain tetap bisa dilabeli, disimpan ke rak, dan dipakai produksi tanpa tertahan.
  - Bila repeat order motif yang sudah pernah ada, Admin Gudang memilih motif existing agar kartu stok motif tetap tergabung rapi.

#### 02. Cetak & Tempel Label Roll
- **Pelaku:** **Admin Gudang**
- **Modul Aplikasi:** `Gudang Kain -> Cetak Label`
- **Input:** Daftar roll hasil GRN dan pilihan ukuran kertas stiker thermal (**4 preset:** `50x30 mm` default, `40x30 mm`, `60x40 mm`, `100x50 mm`).
- **Output:** Stiker QR roll tercetak (format uppercase berkecepatan baca tinggi pada thermal 203-DPI) dan ditempel fisik pada ujung roll.
- **Cabang / Kemungkinan:** Label dapat dicetak ulang kapan saja dari detail/daftar roll apabila stiker sobek atau terlepas di gudang.

#### 03. Scan Masuk Rak Gudang Kain
- **Pelaku:** **Admin Gudang** (dan **Admin Finance** bila ada roll berstatus Menunggu Nota)
- **Modul Aplikasi:** `Gudang Kain -> Scan Masuk Rak` & `Laporan Valuasi -> Menunggu Nota`
- **Input:** Scan QR roll melalui kamera HP atau barcode scanner USB, lalu tentukan lokasi rak fisik (`RAK-A1`, `RAK-B2`, dst).
- **Output:** Status roll berubah menjadi **Di Rak** (`in_stock`) dengan posisi rak tercatat akurat. Jika sebelumnya Menunggu Nota, Admin Finance mengisi harga real begitu nota supplier tiba.
- **Cabang / Kemungkinan:** Roll yang belum di-scan masuk tetap berada pada antrean scan sehingga stok fisik rak tidak tercampur dengan barang di area bongkar.

#### 04. Terbit SPK Multi-Motif & Model
- **Pelaku:** **Koordinator Produksi**
- **Modul Aplikasi:** `Perencanaan SPK -> Buat SPK & Katalog Model`
- **Input:** Pilihan model baju dari Master Model, jumlah `titik_kancing`, satu atau lebih motif kain dalam satu SPK, serta target jumlah roll per motif.
- **Output:** SPK aktif terbit (`SPK-*`) dan langsung muncul di **Monitor SPK** pada Dashboard Admin Gudang.
- **Cabang / Kemungkinan:**
  - Satu SPK dapat memproduksi beberapa motif sekaligus secara paralel.
  - Target roll dapat disesuaikan selama SPK belum ditutup.
  - Jika stok roll motif berada di bawah batas aman, sistem memunculkan peringatan stok minim (*Min-Stock Alert*).

#### 05. Scan Keluar ke Meja Gelar
- **Pelaku:** **Admin Gudang**
- **Modul Aplikasi:** `Gudang Kain -> Scan Keluar ke SPK`
- **Input:** Pilih SPK aktif yang membutuhkan kain, lalu scan fisik QR roll sesuai motif pada SPK.
- **Output:** Status roll berpindah menjadi **Di Meja Cutting** (`issued_to_cutting`) dan nilai kain berpindah rapi dari persediaan rak ke WIP SPK.
- **Cabang / Kemungkinan:**
  - Jika scan melebihi target roll SPK, sistem menampilkan dialog konfirmasi over-target wajib isi alasan.
  - Jika saat kain digelar ditemukan cacat pabrik (belang, bolong, pudar, sobek, noda oli), Admin Produksi mengeksekusi **Scan Hasil Gelar**: roll cacat masuk **Karantina Retur** (`karantina_retur`), SPK otomatis berstatus **Ditunda (Kain Cacat)**, dan Admin Gudang mencetak **Surat Jalan Retur A4** (`SJ-*`).
  - Untuk roll utuh lain di SPK yang sama, Admin Produksi memilih 1 dari 3 disposisi: **Dikembalikan ke Rak** (melalui **Serah Terima 2 Tahap** bersama Admin Gudang), **Alihkan ke SPK Lain** bermotif sama, atau **Ditahan Sementara di Ruang Produksi**. Detail lengkap ada pada dokumen pendamping `docs/FLOWCHART_CACAT_MEJA_GELAR.md`.

---

### Fase B: Lantai Produksi, QC & Pengendalian Kualitas (Tahap 06 sampai 10)

#### 06. Gelar, Cutting, Permak & Majun
- **Pelaku:** **Admin Produksi** (didukung **Admin Inventory** untuk aksesoris SPK)
- **Modul Aplikasi:** `Produksi & QC -> Meja Gelar & Cutting`
- **Input:**
  - Matriks hasil potong per motif & ukuran (`ALL`, `S`, `M`, `L`, `XL` sesuai pola model).
  - Cadangan kain permak (`meter`) yang disisihkan untuk kebutuhan perbaikan jahit.
  - Limbah kain / majun (`kg`) beserta pencatatan penjualan majun pada tanggal fleksibel (tidak terpaku hari tertentu).
- **Output:** Total kuota pcs hasil potong terkunci per ukuran untuk menjadi plafon pembagian jahit; stok cadangan permak dan riwayat majun tercatat rapi.
- **Cabang / Kemungkinan:** Admin Inventory mencatat pengeluaran benang, resleting, kancing, atau sparepart ke SPK terkait (`spk`) maupun pemakaian umum (`umum`), termasuk pengembalian sisa aksesoris dari SPK (`return_from_spk`).

#### 07. Bagi Garapan Jahit & Kancing
- **Pelaku:** **Admin Produksi** -> Penjahit / CMT / Tukang Kancing (Non-User)
- **Modul Aplikasi:** `Produksi & QC -> Bagi Garapan & Kancing`
- **Input:** Distribusi kuota pcs potongan ke masing-masing penjahit/CMT, pencatatan **Oper Garapan** bila pekerjaan dialihkan ke penjahit lain, serta pencatatan **Proses Kancing** bila model memiliki `titik_kancing > 0`.
- **Output:** Sisa kuota dan progres pengerjaan terlacak per pekerja secara transparan untuk dasar Final QC dan Payroll Borongan.
- **Cabang / Kemungkinan:**
  - Apabila model baju tidak memiliki kancing (`titik_kancing = 0`), sistem melewati tahap kancing secara otomatis tanpa perlu input kosong.
  - Sistem memblokir pembagian jahit yang melebihi total hasil potong agar tidak terjadi kelebihan kuota fiktif.

#### 08. Final QC per Pcs & Ukuran
- **Pelaku:** **Admin Produksi**
- **Modul Aplikasi:** `Produksi & QC -> Final QC & Sortir`
- **Input:** Barang selesai jahit diserahkan fisik langsung dari penjahit/CMT ke meja QC **tanpa perlu scan**. Admin Produksi menginput hasil pemeriksaan per penjahit dan per ukuran ke 4 kategori tegas:
  1. **Grade A** (lolos standar utama)
  2. **Grade B** (lolos dengan catatan cacat minor / kelas B)
  3. **Rework** (perlu perbaikan fisik penjahit)
  4. **Reject** (gagal total, tidak dapat dijual sebagai barang jadi)
- **Output:** Rekap kualitas per penjahit, motif, dan ukuran tersimpan langsung dengan validasi kuota ketat.
- **Cabang / Kemungkinan:**
  - **Grade A** dan **Grade B** langsung melaju ke Tahap 09 (pembuatan batch QR siap gudang).
  - **Rework** dan **Reject** otomatis dipisahkan ke jalur kendali Tahap 10 dan tidak pernah tercampur ke stok siap jual.

#### 09. Label QR per Ukuran & Uap Fleksibel
- **Pelaku:** **Admin Produksi** -> Bagian Uap & Packing (Non-User)
- **Modul Aplikasi:** `Produksi & QC -> Final QC & Label FG`
- **Input:** Penyimpanan hasil Final QC otomatis membentuk **1 Batch QR per Ukuran & Grade** (baik untuk Grade A maupun Grade B). Admin Produksi cukup klik tombol cetak tunggal (**Cetak Label**) dengan 4 pilihan ukuran stiker thermal (`50x30`, `40x30`, `60x40`, `100x50` mm).
- **Output:** Stiker QR ditempel pada ikatan/polybag sesuai ukuran & grade. Bagian Uap & Packing mengerjakan uap, pelicinan, dan pengemasan secara fisik di lantai **tanpa login dan tanpa input ulang di aplikasi**.
- **Cabang / Kemungkinan:**
  - Tidak ada aturan kaku yang melarang Grade B untuk diuap; proses uap fisik bersifat fleksibel mengikuti kebutuhan bahan/model di lapangan.
  - Sistem menghilangkan kerja input ganda (*double-entry*) di pos uap sehingga pergerakan fisik dari meja QC -> Uap/Packing -> Gudang Jadi berjalan ringkas.

#### 10. Siklus Rework & Karantina Reject Fisik
- **Pelaku:** **Admin Produksi** & **Admin Finance**
- **Modul Aplikasi:** `Produksi & QC -> Rework & Karantina Reject` dan `Payroll Borongan -> Koreksi`
- **Input:**
  - **Jalur Rework:** Unit Rework dikembalikan fisik ke penjahit asal (status **bukan stok FG** dan **belum masuk hitungan upah**; kebutuhan kain permak dicatat `0 m` bila hanya bongkar-jahit ulang atau diisi sesuai meter aktual). Saat barang kembali dari penjahit, Admin Produksi melakukan **Pemeriksaan Ulang Rework** menjadi: **Naik Grade A**, **Turun Grade B**, atau **Reject**.
  - **Jalur Reject:** Unit Reject otomatis tercatat pada lokasi fisik **`KARANTINA-REJECT`** dengan 4 status disposisi fisik: **`Di Karantina Reject`**, **`Diambil Penjahit`**, **`Dialihkan ke Majun / BS`**, atau **`Dimusnahkan`**.
- **Output:**
  - Rework yang lulus langsung membentuk batch QR sesuai ukuran & grade akhir dan masuk perhitungan upah **tanpa bayar ganda**.
  - Reject memiliki jejak fisik yang jelas dan otomatis memicu pengingat potongan/koreksi upah pada modul Payroll Admin Finance.
- **Cabang / Kemungkinan:** Jika unit Rework tetap rusak saat pemeriksaan ulang, unit berpindah menjadi Reject di `KARANTINA-REJECT` tanpa pernah masuk stok Gudang Jadi.

---

### Fase C: Gudang Jadi, Distribusi & Buku Besar Zero-Leak (Tahap 11 sampai 12)

#### 11. Scan Masuk & Stok Gudang Jadi
- **Pelaku:** **Admin Gudang**
- **Modul Aplikasi:** `Gudang Jadi -> Scan Masuk & Stok Ready`
- **Input:** Scan QR batch/polybag yang diterima dari Bagian Uap & Packing menggunakan kamera HP atau scanner USB, lalu tentukan rak tujuan (`FG-A1` untuk Grade A, `FG-GRADE-B` untuk Grade B, dst).
- **Output:** Stok barang jadi siap jual bertambah akurat menurut model, motif, ukuran, dan grade, mendukung **Dual-Mode FG** (`batch` maupun `per_pcs`).
- **Cabang / Kemungkinan:** Setiap batch/unit memiliki riwayat lengkap asal SPK, motif, dan ukuran yang bisa diperiksa cepat via pindai QR.

#### 12. Pengiriman Marketplace/Grosir & Payroll Zero-Leak
- **Pelaku:** **Admin Gudang** -> Marketplace/Grosir/Pasar (Non-User); **Admin Finance** & **Owner**
- **Modul Aplikasi:** `Gudang Jadi -> Pengiriman & Retur`, `Payroll Borongan`, `Laporan Valuasi & HPP`
- **Input:**
  - Pengeluaran stok barang jadi ke kanal penjualan (Marketplace, Grosir, Pasar, atau penjualan obral Grade B).
  - Review koreksi Grade B & Reject oleh Finance, lalu penutupan **Payroll Borongan** dengan rentang tanggal periode bebas (fleksibel, tidak terkunci hari mingguan tertentu).
  - Pemantauan **Laporan Valuasi Aset** & HPP SPK oleh Owner dan Admin Finance.
- **Output:** Stok keluar terkendali, slip upah borongan penjahit & tukang kancing terbit rapi, dan seluruh nilai rupiah dari kain masuk, WIP, aksesoris, tenaga kerja, barang jadi, HPP terjual, hingga kain cacat keluar buku terrekonsiliasi ketat dengan **`Selisih Rp 0`**.
- **Cabang / Kemungkinan:** Jika ada **Retur Pelanggan** dari Marketplace/Grosir, barang tidak langsung kembali ke rak jual melainkan masuk alur **QC Retur Pelanggan** untuk dipastikan kelayakannya terlebih dahulu.

---

## 3. Matriks 6 Pengguna Sistem & 4 Pihak Non-Pengguna

### 3A. 6 Pengguna Sistem (Memiliki Akun Login & RBAC Ketat)

| No | Peran Sistem (`role`) | Visibilitas Nilai Rp | Modul Utama yang Diakses | Wewenang & Batasan Operasional |
| --- | --- | --- | --- | --- |
| 1 | **Owner** (`owner`) | **100% Terbuka** | Semua Modul & Pengaturan | Memantau Valuasi Aset (`Selisih Rp 0`), mengatur HPP/tarif, mengaktifkan/mengunci Payroll, mengelola akun user & `extra_capabilities`, serta pengaturan identitas perusahaan. Bersifat **read-only** pada scan operasional lantai agar pemisahan tugas terjaga. |
| 2 | **Admin Finance** (`admin_finance`) | **100% Terbuka** | Dashboard, Gudang Kain (Nota), Laporan Valuasi, Payroll Borongan | Melengkapi harga kain/aksesoris berstatus **Menunggu Nota**, menyelesaikan dokumen retur supplier (tutup fisik / refund / credit note), mengelola HPP/COGS, meninjau koreksi Grade B & Reject, serta menjalankan Payroll borongan periode fleksibel. |
| 3 | **Koordinator Produksi** (`koordinator_produksi`) | **0% (Fisik Saja)** | Dashboard, Perencanaan SPK, Monitor Gudang, Produksi, Gudang Jadi, Aksesoris | Menerbitkan & mengelola SPK Multi-Motif, mengelola katalog Master Model fisik (termasuk `titik_kancing`), memantau peringatan stok minim (*Min-Stock Alerts*), dan mengawal progres WIP lintas divisi tanpa melihat nominal Rupiah. |
| 4 | **Admin Gudang** (`admin_gudang`) | **0% (Fisik Saja)** | Dashboard, Gudang Kain, Gudang Jadi *(+ Aksesoris jika diberi `extra_capabilities`)* | Menginput GRN roll kain, mencetak stiker QR 4 ukuran, menjalankan Scan-In rak & Scan-Out ke SPK, membuat Surat Jalan Retur, menerima Scan-In FG (mode `batch` / `per_pcs`), serta mencatat pengiriman ke Marketplace/Grosir/Pasar. Nilai aset & HPP disembunyikan penuh. |
| 5 | **Admin Produksi** (`admin_produksi`) | **0% (Fisik Saja)** | Dashboard, Perencanaan SPK, Produksi & Final QC | Menjalankan Scan Hasil Gelar (cacat/retur 2 tahap), input matriks cutting per ukuran, cadangan permak (meter), limbah majun (kg + jual majun), bagi garapan jahit & kancing, Final QC per pcs/ukuran, cetak label FG, siklus Rework, dan karantina Reject (`KARANTINA-REJECT`). |
| 6 | **Admin Inventory** (`admin_inventory`) | **0% (Fisik Saja)** | Dashboard, Aksesoris & Sparepart | Mencatat barang masuk/keluar aksesoris & sparepart untuk kebutuhan SPK (`spk`) maupun umum (`umum`), pengembalian sisa dari SPK (`return_from_spk`), serta Stock Opname berkala. Dapat dirangkap oleh Admin Gudang melalui fitur **`extra_capabilities`** yang diatur Owner. |

### 3B. 4 Pihak Non-Pengguna (Mitra Fisik Tanpa Akun Login)

| No | Pihak Non-Pengguna | Pengguna Penghubung di Sistem | Peran Fisik di Lapangan | Bukti / Dokumen Serah Terima |
| --- | --- | --- | --- | --- |
| 1 | **Supplier Kain & Aksesoris** | Admin Gudang, Admin Inventory, Admin Finance | Mengirim roll kain & aksesoris, mengirim nota harga resmi, menerima retur fisik roll cacat pabrik, atau mengirim roll pengganti (diterima sebagai GRN baru). | Surat Jalan Datang, Nota Pembelian, dan Surat Jalan Retur A4 (`SJ-*`). |
| 2 | **Penjahit / CMT / Tukang Kancing** | Admin Produksi & Admin Finance | Mengambil potongan kain sesuai kuota, menjahit/memasang kancing, menyetor barang jadi langsung ke meja Final QC tanpa scan, memperbaiki unit Rework, dan menerima pembayaran borongan. | Catatan Garapan SPK, Hasil Final QC per Pekerja, dan Slip Payroll Borongan. |
| 3 | **Bagian Uap & Packing** | Admin Produksi -> Admin Gudang | Menerima barang lulus Final QC yang sudah ditempeli stiker QR per ukuran & grade, melakukan uap fisik secara fleksibel (Grade A maupun Grade B), merapikan, dan mengemas polybag. | Stiker QR Batch per Ukuran & Grade yang langsung dipindai Admin Gudang saat masuk rak FG. |
| 4 | **Marketplace / Grosir / Pasar** | Admin Gudang *(dan Admin Produksi bila terjadi retur)* | Menerima pengiriman barang jadi siap jual dari Gudang Jadi dan dapat mengembalikan barang retur pelanggan jika ada ketidaksesuaian. | Catatan Pengiriman Barang Jadi dan Form QC Retur Pelanggan. |

---

## 4. Lima Skenario Kasus Lapangan (Contoh Angka & Rekonsiliasi)

### Kasus 01: Roll Cacat di Meja Gelar -> Karantina Retur & Pemotongan Nilai Aset (K-14 Zero-Leak)
- **Situasi:** SPK `SPK-2026-014` menarik **2 roll** motif *Polkadot Navy* ke Meja Gelar, masing-masing **80 yd** dengan harga **Rp 40.000/yd** (total nilai keluar ke SPK = `160 yd x Rp 40.000 = Rp 6.400.000`). Saat Roll 1 digelar, **20 yd** layak potong dan **60 yd** cacat belang pabrik. Roll 2 masih utuh belum digunting.
- **Langkah di Sistem:**
  1. Admin Produksi membuka **Scan Hasil Gelar**, memindai Roll 1, dan mencatat **60 yd cacat** (template alasan: *belang pabrik*). Roll 1 berubah status menjadi `karantina_retur` dan SPK otomatis menjadi **Ditunda (Kain Cacat)**.
  2. Pada prompt roll utuh lain di SPK yang sama, Admin Produksi memilih **Dikembalikan ke Rak** untuk Roll 2 (status `menunggu_kembali_rak`).
  3. Admin Gudang memindai Roll 2 pada menu **Scan Masuk Roll ke Rak** (sumber: *Pengembalian dari meja gelar*) sehingga Roll 2 kembali ke `RAK-A1` (`in_stock`).
  4. Admin Gudang mengirim fisik 60 yd Roll 1 ke supplier memakai **Surat Jalan Retur A4**, lalu Admin Finance menutup dokumen retur fisik (`no_settlement` `Rp 0`) atau mencatat uang masuk `refund` jika supplier mentransfer penggantian.
- **Rekonsiliasi Nilai Buku (Zero-Leak):**
  - Kain terpakai WIP SPK (Roll 1 bersih): `20 yd x Rp 40.000 = Rp 800.000`
  - Kain utuh kembali ke Rak (Roll 2): `80 yd x Rp 40.000 = Rp 3.200.000`
  - Kain cacat langsung dikeluarkan dari nilai buku (K-14 Non-Aset): `60 yd x Rp 40.000 = Rp 2.400.000`
  - **Total Terpertanggungjawabkan:** `Rp 800.000 + Rp 3.200.000 + Rp 2.400.000 = Rp 6.400.000` -> **`Selisih Rp 0`**.

### Kasus 02: Harga Kain Menunggu Nota -> Pelunasan Finance Tanpa Menghambat Produksi
- **Situasi:** Pagi pukul 08.30 WIB, tiba **3 roll** bahan *Rayon Twill* (masing-masing **80 yd**, total **240 yd**). Sopir supplier hanya membawa Surat Jalan tanpa harga; nota resmi baru dikirim lewat admin supplier sore pukul 16.00 WIB.
- **Langkah di Sistem:**
  1. Admin Gudang input GRN 3 roll dengan mengaktifkan opsi **Harga Menunggu Nota** (`Rp 0` sementara), mencetak 3 label QR `50x30 mm`, dan scan masuk ke `RAK-B2`.
  2. Pukul 10.00 WIB, Koordinator Produksi menerbitkan SPK dan Admin Gudang men-scan keluar 1 roll (80 yd) ke Meja Cutting. Produksi berjalan tanpa jeda.
  3. Pukul 16.00 WIB, nota tiba dengan harga **Rp 35.000/yd** (total **Rp 8.400.000**). Admin Finance membuka panel **Menunggu Nota** dan memasukkan harga resmi.
- **Rekonsiliasi Nilai Buku:**
  - 2 roll tersisa di Rak (`160 yd`): otomatis tervaluasi **Rp 5.600.000**.
  - 1 roll di WIP SPK (`80 yd`): otomatis terhitung dalam HPP SPK sebesar **Rp 2.800.000**.
  - Total aset & WIP: **Rp 8.400.000**, **`Selisih Rp 0`**.

### Kasus 03: Rework 2 Pcs Size M -> Perbaikan Penjahit -> 1 Grade A & 1 Grade B Tanpa Bayar Ganda
- **Situasi:** Penjahit A mendapat kuota **10 pcs Size M** dengan tarif borongan jahit **Rp 18.000/pcs**. Saat disetor fisik ke meja Final QC, **8 pcs** mulus Grade A dan **2 pcs** jahitan kerah meleset sehingga masuk Rework.
- **Langkah di Sistem:**
  1. Admin Produksi menginput Final QC untuk Penjahit A (Size M): `Grade A = 8`, `Grade B = 0`, `Rework = 2`, `Reject = 0`.
  2. Sistem langsung membentuk batch QR untuk **8 pcs Grade A** dan mencatat hak upah sementara hanya untuk 8 pcs (`8 x Rp 18.000 = Rp 144.000`). **2 pcs Rework** dikembalikan fisik ke Penjahit A (status bukan stok FG, belum dibayar; pemakaian kain permak dicatat `0 m` karena hanya bongkar jahitan, atau diisi meter aktual bila ganti panel).
  3. Besoknya Penjahit A menyetor kembali 2 pcs tersebut. Admin Produksi menjalankan **Pemeriksaan Ulang Rework**: **1 pcs naik Grade A** dan **1 pcs turun Grade B**.
- **Rekonsiliasi Fisik & Upah:**
  - Total akhir Penjahit A: `9 Grade A + 1 Grade B = 10 pcs` (tepat sesuai kuota, 0 pcs hilang).
  - Tidak terjadi pembayaran ganda untuk 8 pcs yang sudah lulus sebelumnya; 2 pcs hasil pemeriksaan ulang baru masuk perhitungan upah dan batch QR setelah lulus sortir.

### Kasus 04: Reject 1 Pcs Size XL -> Lokasi `KARANTINA-REJECT` -> Disposisi & Pengingat Potongan
- **Situasi:** Pada pemeriksaan Final QC Size XL milik Penjahit B, ditemukan **1 pcs** robek parah terkena pisau obras di bagian dada dan tidak mungkin diperbaiki.
- **Langkah di Sistem:**
  1. Admin Produksi mencatat `Reject = 1` pada Size XL Penjahit B. Sistem secara otomatis menempatkan unit pada catatan lokasi fisik **`KARANTINA-REJECT`** dan memblokirnya agar tidak pernah masuk stok Gudang Jadi.
  2. Setelah dikonfirmasi ke kepala produksi, Admin Produksi memperbarui status disposisi fisik menjadi **`Diambil Penjahit`** (atau **`Majun-BS`** bila diserahkan ke limbah kain).
  3. Pada akhir periode Payroll, panel **Koreksi Grade B & Reject** di akun Admin Finance otomatis memunculkan pengingat 1 pcs Reject atas nama Penjahit B beserta status disposisinya.
- **Rekonsiliasi Fisik & Keuangan:**
  - Stok Gudang Jadi bersih 100% dari barang rusak.
  - Barang fisik reject tidak menguap tanpa kabar karena tercatat posisinya di `KARANTINA-REJECT`.
  - Admin Finance memiliki bukti objektif untuk memutuskan potongan atau penyesuaian upah borongan.

### Kasus 05: Uap Fisik Fleksibel di Lantai Tanpa Double-Entry Sistem
- **Situasi:** Hasil sortir Final QC model *Abaya Linen* menghasilkan **24 pcs Size L Grade A** dan **4 pcs Size L Grade B**. Secara standar toko, baik Grade A maupun Grade B sama-sama diuap dahulu agar rapi sebelum masuk plastik polybag.
- **Langkah di Sistem:**
  1. Sesaat setelah Admin Produksi menekan Simpan pada Final QC, sistem langsung menciptakan **2 Batch QR**: `1 Batch L-Grade A (24 pcs)` dan `1 Batch L-Grade B (4 pcs)`.
  2. Admin Produksi mencetak label stiker QR dalam 1 klik (misal ukuran `50x30 mm`), menempelkannya ke ikatan, lalu menyerahkan fisik ke Bagian Uap & Packing.
  3. Bagian Uap & Packing menguap dan mengemas kedua grade secara fleksibel tanpa perlu membuka komputer atau menginput ulang data apa pun.
  4. Setelah dikemas, Admin Gudang men-scan QR kedua batch tersebut ke rak **`FG-A1`** (24 pcs Grade A) dan **`FG-GRADE-B`** (4 pcs Grade B).
- **Hasil Operasional:** Nol pekerjaan input ganda (*zero double-entry*), fleksibilitas uap di lantai terjaga penuh, dan stok Gudang Jadi tersortir presisi per ukuran dan grade.

---

## 5. Referensi Cepat Kode QR & Ukuran Stiker Thermal

| Objek Fisik | Prefiks Kode QR | Dicetak Oleh | Pilihan Ukuran Stiker Thermal (203-DPI) |
| --- | --- | --- | --- |
| Roll Kain Baku | `ALR-R-*` | Admin Gudang | `50x30 mm` (default), `40x30 mm`, `60x40 mm`, `100x50 mm` |
| Batch / Polybag Barang Jadi | `ALR-FG-*` / Batch QR per Ukuran & Grade | Admin Produksi / Admin Gudang | `50x30 mm` (default), `40x30 mm`, `60x40 mm`, `100x50 mm` |
| Surat Jalan Retur Supplier | `SJ-*` | Admin Gudang | Format Cetak A4 (`Cetak Dokumen A4`) |
| SPK Produksi | `SPK-*` | Koordinator Produksi | Tampil di Monitor SPK & Cetak Dokumen A4 |
