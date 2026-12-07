# Alur Penanganan Kain Cacat di Meja Gelar (Serah Terima 2 Tahap & K-14 Keluar Buku Langsung) — Alora Garment

Dokumen ini menetapkan prosedur operasional resmi dan arsitektur status **Alora Garment SIM** saat ditemukan kain cacat di **Meja Gelar & Cutting**, termasuk pengelolaan roll utuh lainnya dalam SPK yang sama, mekanisme **Serah Terima 2 Tahap (Admin Produksi -> Admin Gudang)**, penundaan dan kelanjutan SPK, serta prinsip **K-14 Simplified Total** di mana yard kain cacat langsung dikeluarkan dari nilai buku persediaan (tanpa pos aset klaim/karantina) dengan jaminan rekonsiliasi buku besar SPK **Selisih Rp 0 (Zero-Leak Ledger)**.

---

## 1. Diagram Alur Lengkap (Mermaid `flowchart TD`)

```mermaid
flowchart TD
    A["Roll Kain Scan-Out dari Gudang Kain ke Meja Gelar SPK"] --> B["Admin Produksi Gelar Kain di Meja Cutting"]
    B --> C{"Ditemukan Cacat Pabrik Saat Gelar?"}

    C -- "Tidak (Semua Layak Potong)" --> C1["Lanjut Potong & Input Matriks Cutting"]
    C1 --> C2["Status Roll: Terpakai SPK (consumed_in_spk)"]

    C -- "Ya (Buka Scan Hasil Gelar 2 Tahap)" --> D["Tahap 1 — Admin Produksi Pindai / Pilih Roll SPK"]
    D --> E{"Roll Sudah Dipotong / Retur Sebagian?"}
    E -- "Ya (consumed_in_spk atau yardReturned > 0)" --> E1["DIBLOKIR: Roll Terpotong Tidak Boleh Kembali Utuh ke Rak"]
    E -- "Tidak (Roll Masih Utuh)" --> F["Pilih Keputusan per Roll"]

    F --> G["(a) Cacat — siapkan retur ke supplier"]
    G --> G1["Catat Yard Diretur & Template Cacat (warna pudar / bolong / belang / sobek pabrik / noda oli)"]
    G1 --> G2["Status Roll: Karantina Retur (karantina_retur) — Nilai Yard Cacat Langsung Keluar Buku (Non-Aset)"]
    G2 --> G3["Status SPK Otomatis: Ditunda (Kain Cacat) + Penanda Ditunda (N hari)"]
    G3 --> G4["Gudang Kain Kirim SJ Retur Fisik -> Finance Tutup Fisik (no_settlement Rp 0) atau Catat Uang Masuk Refund (Roll Baru Masuk via GRN Normal)"]

    G3 --> H{"Masih Ada Roll Utuh Lain di SPK Sama?"}
    H -- "Ya — Auto-Prompt Muncul" --> H1["Banner: Ada roll cacat di SPK ini — kembalikan roll utuh lainnya ke rak gudang?"]
    H1 --> I["Pilih 1 dari 3 Disposisi untuk Setiap Roll Utuh Lain"]

    I --> J1["(i) Dikembalikan ke Rak — Alasan: Motif lain satu SPK cacat"]
    J1 --> J2{"Guard Motif Sudah Terpotong?"}
    J2 -- "Menyisakan 0 Roll Terpakai" --> J2B["DIBLOKIR: Motif Sudah Ada Hasil Potong"]
    J2 -- "Aman" --> J3["Status Roll: Menunggu Diterima Kembali di Rak (menunggu_kembali_rak)"]

    I --> K1["(ii) Alihkan ke SPK Lain (Motif Sama)"]
    K1 --> K2{"Melebihi Target Roll SPK Tujuan?"}
    K2 -- "Ya Tanpa Konfirmasi" --> K2B["Wajib Centang Konfirmasi Over-Target & Isi Alasan"]
    K2 -- "Aman / Dikonfirmasi" --> K3["Status Roll: Di Meja Cutting SPK Tujuan (issued_to_cutting)"]
    K3 --> K4["Jika SPK Tujuan Sedang Ditunda: Otomatis Lanjut ke Proses Cutting"]
    K3 --> K5["Guard Tahap 2: Roll yang Dialihkan Tidak Bisa Di-Scan Kembali ke Rak"]

    I --> L1["(iii) Tahan Sementara di Ruang Produksi"]
    L1 --> L2["Status Roll: Ditahan di Ruang Produksi (ditahan_meja_gelar)"]

    J3 --> M{"Tindakan Lanjutan Admin Gudang"}
    L2 --> M

    M -- "Tahap 2: Scan Masuk Kembali ke Rak" --> N["Admin Gudang Pilih: Pengembalian dari meja gelar (motif lain satu SPK cacat)"]
    N --> N1["Lokasi Terima Otomatis: Ruang Produksi + Isi Lokasi Rak Tujuan"]
    N1 --> N2["Pindai Fisik QR Roll — Status Kembali: Tersedia di Rak (in_stock)"]
    N2 --> N3["Riwayat Mutasi Tercatat: scan_in_from_gelar (Lokasi Terima & SPK Asal)"]

    M -- "Ambil Langsung di Ruang Produksi (Scan-Out)" --> O["Admin Gudang Scan-Out Roll (Di Ruang Produksi — Siap Scan Ulang) ke SPK Sama / Lain"]
    O --> O1["Status Roll: Di Meja Cutting (issued_to_cutting)"]

    G3 --> P{"Pemulihan SPK Ditunda (Kain Cacat)"}
    P -- "Otomatis: Scan-Out Roll Pengganti ke SPK Ini" --> P1["Status SPK Otomatis Kembali: Proses Cutting (hapus pausedAt & pauseReason)"]
    P -- "Manual: Koordinator Produksi Klik Lanjutkan SPK" --> P1
    P -- "Batal Total (Semua Roll Utuh Sudah Kembali & 0 Pemotongan)" --> P2["Koordinator Produksi Batalkan SPK (cancelled)"]

    P1 --> Q{"Roll Pengganti Juga Cacat Saat Gelar?"}
    Q -- "Ya (Cacat Berulang)" --> D
    Q -- "Tidak" --> C1

    G2 --> Z["Jaminan Zero-Leak Ledger (K-14): Nilai Cacat Tercatat Keluar Buku & Buku Besar SPK Tetap Seimbang (Selisih Rp 0)"]
    J3 --> Z
    K3 --> Z
    L2 --> Z
    N2 --> Z
    O1 --> Z
```

---

## 2. Aturan Resmi Pengembalian Roll ke Rak (4 Syarat)

Setiap pengembalian roll kain utuh dari Meja Gelar kembali ke stok rak Gudang Kain **wajib** memenuhi keempat syarat berikut:

1. **Roll Masih Utuh dan Belum Digunting / Dipotong**: Roll harus berstatus aktif di meja gelar (`issued_to_cutting`) atau ditahan di ruang produksi (`ditahan_meja_gelar`) dengan `yardReturned = 0` dan belum berstatus `consumed_in_spk`. Roll yang sudah dipotong sebagian atau seluruhnya dilarang dikembalikan sebagai roll utuh ke rak.
2. **Wajib Melalui Serah Terima 2 Tahap (Two-Stage Handshake)**:
   - **Tahap 1 (Admin Produksi)**: Menandai roll dengan pilihan **`Dikembalikan ke Rak`** (alasan standar: **`Motif lain satu SPK cacat`**). Status roll berubah menjadi **`Menunggu Diterima Kembali di Rak`** (`menunggu_kembali_rak`) dan belum dihitung sebagai stok siap di rak sampai fisik diterima gudang.
   - **Tahap 2 (Admin Gudang)**: Membuka menu **Scan Masuk Roll ke Rak**, memilih **`Pengembalian dari meja gelar (motif lain satu SPK cacat)`** (dengan **`Lokasi Terima`** otomatis **`Ruang Produksi`**), lalu memindai fisik QR roll untuk menempatkannya kembali ke **`Tersedia di Rak`** (`in_stock`).
3. **Tidak Sedang Dialihkan ke SPK Lain**: Roll yang telah dipindahkan melalui **`Alihkan ke SPK Lain`** langsung berpindah menjadi `issued_to_cutting` pada SPK tujuan dan otomatis diblokir bila ada upaya Scan-In pengembalian ke rak.
4. **Menjaga Integritas Pemotongan Motif**: Apabila suatu motif pada SPK sudah mencatat hasil potong (`totalCutPcs > 0`), sistem menolak pengembalian atau pemindahan roll apabila aksi tersebut menyisakan **0 roll terpakai** pada motif tersebut.

---

## 3. Ringkasan Konservasi Nilai Buku (K-14 Simplified Total — Zero-Leak `Selisih Rp 0`)

| Status Roll Kain | Lokasi Fisik | Perlakuan Valuasi Buku Besar | Dampak Selisih Ledger |
| --- | --- | --- | --- |
| `in_stock` | Rak Gudang Kain | Persediaan Kain Aktif di Rak (`rawFabricInStockRp`) | `Rp 0` |
| `issued_to_cutting` | Meja Gelar / Cutting SPK | WIP Produksi (Kain Bersih Masuk SPK) | `Rp 0` |
| `menunggu_kembali_rak` | Menunggu Serah Terima Gudang | Persediaan Kain Aktif (Utuh) | `Rp 0` |
| `ditahan_meja_gelar` | Ditahan Utuh di Ruang Produksi | Persediaan Kain Aktif (Utuh) | `Rp 0` |
| `karantina_retur` / `dikirim_ke_supplier` | Area Karantina / Pengiriman Fisik ke Supplier | **Keluar dari Nilai Aset Aktif**: porsi `yardReturned` langsung dikeluarkan dari buku (`removedDefectiveRollsRp` / `DefectiveRollRemovalEvent`, tanpa pos aset klaim); porsi terpakai tetap di WIP SPK | `Rp 0` |
| `selesai_retur` | Dokumen Retur Fisik Selesai | **Penutupan Dokumen Fisik** (`no_settlement` `Rp 0`), pencatatan uang masuk `refund` (`supplierRefundReceivedRp` di Pos Operasional Non-SPK), atau memo `credit_note`. Apabila supplier mengirim roll pengganti, roll diterima sebagai kiriman baru normal melalui GRN Gudang Kain tanpa tautan selisih ke SJ lama | `Rp 0` |

> Seluruh perpindahan status dan pengeluaran nilai kain cacat di atas terekam lengkap di `rollHistory` (`grn`, `scan_in_supplier`, `scan_out_spk`, `gelar_defective` beserta `yardRemoved` & `removedValueRp`, `gelar_return_to_rack`, `gelar_redirect_spk`, `gelar_hold`, `scan_in_from_gelar`), `removedDefectiveRollEvents`, serta `auditLogs` (`REMOVE_DEFECTIVE_ROLL_VALUE`) dengan zona waktu **WIB (`Asia/Jakarta`, UTC+7)**.
