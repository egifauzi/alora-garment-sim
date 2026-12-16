# Skema Gelombang 3: Vercel Domain Pembanding (Staging HTTPS), Versioning & Rollback Cepat

**Status Eksekusi Saat Dokumen Ini Dibuat:** **BELUM ADA `git push` ATAU DEPLOYMENT APA PUN.**  
Link produksi `https://alora-garment.vercel.app` masih terpaku 100% pada `origin/main` commit **`3bea767`** dan sama sekali tidak tersentuh. Dokumen ini adalah panduan operasional siap eksekusi begitu G memberi lampu hijau.

---

## 1. Tujuan & Alasan Arsitektur Dual-Project Vercel

Menguji pembaruan di `localhost` atau IP LAN lokal (HTTP biasa) sering memblokir akses **kamera QR di iPhone** karena iOS WebKit mewajibkan **HTTPS valid** (terutama pada Safari, Chrome iOS, dan Web App *Add to Home Screen*). Membuat sertifikat dev lokal (CA cert) di setiap HP juga merepotkan dan rawan error.

Solusinya adalah **2 Project Vercel terpisah** dari 1 repositori Git yang sama:

```mermaid
flowchart LR
    REPO["Repositori Git Alora Garment"] --> BR_MAIN["Branch: main (Terkunci di 3bea767)"]
    REPO --> BR_STG["Branch: staging (Kandidat Update R23+)"]

    BR_MAIN --> V_PROD["Vercel Project 1: alora-garment\nhttps://alora-garment.vercel.app\n(Produksi / Versi Stabil Pembanding)"]
    BR_STG --> V_STG["Vercel Project 2: update-alora-garment\nhttps://update-alora-garment.vercel.app\n(Staging HTTPS Let's Encrypt Otomatis)"]

    V_STG --> QA["Uji Banding oleh G di iPhone + Mac\n(Kamera QR HTTPS, Print Thermal 4 Ukuran, QC, Flow Guide)"]
    QA -- "Disetujui G" --> PROMO["Promosi: Fast-Forward staging -> main"]
    PROMO --> V_PROD
    V_PROD -. "Jika Perlu Mundur (< 30 detik)" .-> RB["Rollback 2-Tingkat:\nTier 1 Vercel Instant Rollback (10 dtk)\nTier 2 Git Tag v1.0-stable-3bea767"]
```

### Ringkasan Perbandingan Dua Domain

| Aspek | Domain Produksi (Stabil) | Domain Pembanding (Staging) |
| --- | --- | --- |
| **URL** | `https://alora-garment.vercel.app` | `https://update-alora-garment.vercel.app` |
| **Project Vercel** | Project eksisting (`alora-garment`) | Project baru terpisah (`update-alora-garment`) |
| **Production Branch** | `main` (terkunci di **`3bea767`**) | `staging` |
| **Sertifikat HTTPS** | Otomatis Let's Encrypt (Vercel) | Otomatis Let's Encrypt (Vercel) |
| **Kamera QR iPhone** | Native HTTPS | Native HTTPS (Safari, Chrome iOS, Web App tanpa install CA cert) |
| **Dampak ke Pengguna Live** | 100% aman, tidak berubah sampai G approve | Terisolasi penuh untuk uji banding berdampingan |

> **Catatan Konfigurasi SPA:** File `vercel.json` di root repositori sudah memiliki rewrite `/(.*) -> /index.html`, sehingga project `update-alora-garment` otomatis mendukung navigasi SPA dan build Vite (`npm run build`, output `dist`) tanpa konfigurasi tambahan.

---

## 2. Keputusan Isolasi Database & Supabase (Pilih 1 dari 3 Opsi)

Di `src/services/supabaseClient.ts`, aplikasi membaca `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Jika keduanya kosong, `isSupabaseConfigured` bernilai `false` dan aplikasi otomatis berjalan dalam mode sandbox lokal (`localStorage` perangkat).

G dapat memilih salah satu dari **3 opsi isolasi** berikut pada pengaturan Environment Variables di project Vercel **`update-alora-garment`**:

| Opsi | Konfigurasi Env di `update-alora-garment` | Kelebihan | Risiko / Batasan | Kapan Dipilih |
| --- | --- | --- | --- | --- |
| **Opsi 1 (Rekomendasi Awal): Sandbox Lokal 0 Risiko** | **Kosongkan** `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` | **0% risiko** menyentuh atau menimpa data live `alora-garment.vercel.app`; langsung bisa tes Dataset Ringkas, Demo Kaya, dan Dataset Kosong di iPhone & Mac secara mandiri. | Perubahan data tidak tersinkron antar-HP karena tersimpan lokal per browser. | Pilihan paling aman untuk uji banding UI, Kamera QR, Cetak Thermal 4 ukuran, Final QC, Rework/Reject, dan Panduan Alur Lengkap. |
| **Opsi 2: Supabase Staging Terpisah (atau `VITE_DEMO_LEDGER_KEY` Khusus)** | Hubungkan ke **project Supabase staging terpisah**, ATAU tambahkan env `VITE_DEMO_LEDGER_KEY=staging` (dengan baris ledger terpisah di tabel `alora_demo.shared_ledger` saat diaktifkan) | Bisa menguji **sinkronisasi lintas perangkat** (misal Admin Gudang scan di iPhone -> Owner lihat di Mac) sambil tetap **100% terisolasi** dari ledger live. | Butuh 1 project Supabase gratis kedua (atau penambahan parameter kunci ledger pada RPC `demo_shared_ledger`). | Saat ingin menguji simulasi multi-perangkat penuh (Gudang iPhone + Produksi iPad + Owner Mac) tanpa mengganggu data live. |
| **Opsi 3: Berbagi Ledger Demo yang Sama** | Salin `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` yang sama persis dari project `alora-garment` | Nol setup database baru; langsung uji sync lintas HP dengan data demo yang sudah ada. | **Perhatian:** Perubahan/reset data dari `update-alora-garment` akan langsung mengubah data yang tampil di `alora-garment.vercel.app` (dan bisa memicu `VERSION_CONFLICT` bila dipakai bersamaan). | Hanya jika G secara sadar ingin mengetes sinkronisasi pada data demo yang sama dan memastikan tidak ada orang lain yang sedang memakai link live. |

**Rekomendasi Praktis:** Mulai dengan **Opsi 1** untuk uji banding awal di iPhone & Mac. Jika seluruh fitur sudah cocok dan G ingin menguji sinkronisasi lintas HP, naik ke **Opsi 2**.

---

## 3. Kontrol Versi & Git Tagging (Sebelum Push Pertama)

Sebelum melakukan push apa pun ke remote, buat penanda permanen (**Git Tag**) pada commit stabil produksi saat ini (`3bea767`) dan setiap kandidat rilis agar riwayat versi mudah dilacak dan tidak pernah hilang.

### 3.1. Tag Permanen Baseline Produksi (`3bea767`)

Jalankan secara lokal dari repo utama (eksekusi nanti saat G menyetujui mulai Gelombang 3):

```bash
# 1. Pastikan commit 3bea767 ada dan cocok dengan origin/main
git show --oneline -s 3bea767

# 2. Buat tag teranotasi pada baseline produksi yang stabil
git tag -a v1.0-stable-3bea767 3bea767 -m "Baseline produksi stabil alora-garment.vercel.app (R21)"

# 3. Verifikasi tag lokal (BELUM push)
git tag -n1 v1.0-stable-3bea767
```

### 3.2. Konvensi Tag Semantik per Rilis

Setiap kandidat rilis yang siap diuji pada `staging` diberi tag semantik deskriptif:

- Baseline live saat ini: `v1.0-stable-3bea767`
- Kandidat update berikutnya (R23 Print + QC + Flow Guide): `v1.1-r23-qc-print`
- Format rilis selanjutnya: `v1.<minor>-r<ronde>-<ringkasan-singkat>` (contoh: `v1.2-r24-staging-sync`)

Contoh memberi tag pada kandidat rilis lokal setelah seluruh test lulus:

```bash
git tag -a v1.1-r23-qc-print HEAD -m "Kandidat R23: Cetak 4 preset, QC Rework/Reject fisik, Uap fleksibel & Panduan Alur"
```

---

## 4. Langkah Setup Domain Pembanding (`update-alora-garment.vercel.app`)

Lakukan langkah ini **hanya setelah G memberi perintah untuk mulai deploy staging**:

### Langkah A: Siapkan Branch `staging` dari Kandidat Terverifikasi (Lokal -> Remote)

```bash
# Pastikan working tree bersih, typecheck 0 error, seluruh test hijau, dan build sukses
npm run typecheck && npm test -- --run && npm run build

# Buat / arahkan branch staging ke commit kandidat (tanpa mengubah origin/main!)
git checkout -B staging

# Push HANYA branch staging dan tag versi (JANGAN push ke main!)
git push -u origin staging
git push origin v1.0-stable-3bea767 v1.1-r23-qc-print
```

### Langkah B: Buat Project Terpisah di Vercel Dashboard

1. Buka **Vercel Dashboard** -> klik **Add New... -> Project**.
2. Import **repositori Git Alora Garment yang sama**.
3. Isi **Project Name:** `update-alora-garment` (otomatis mendapat domain `https://update-alora-garment.vercel.app` dengan HTTPS Let's Encrypt).
4. Buka **Settings -> Git -> Production Branch**, ubah dari `main` menjadi **`staging`**, lalu simpan.
5. Pastikan **Build & Development Settings**:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
6. Buka **Settings -> Environment Variables**:
   - Untuk **Opsi 1 (Rekomendasi)**: biarkan kosong (0 risiko ke data live).
   - Untuk **Opsi 2 / Opsi 3**: masukkan variabel sesuai keputusan di Bagian 2.
7. Klik **Deploy** (atau Redeploy branch `staging`) dan tunggu status **Ready**.
8. Pastikan di project lama (`alora-garment`) **Production Branch** tetap `main` dan deployment aktif tetap **`3bea767`**.

### Langkah C: Checklist Uji Banding oleh G (iPhone + Mac)

Buka berdampingan `https://alora-garment.vercel.app` (lama) dan `https://update-alora-garment.vercel.app` (baru):

- [ ] **Kamera QR HTTPS di iPhone** (Safari, Chrome iOS, dan Web App *Add to Home Screen*) langsung menyala & membaca kode QR roll/FG.
- [ ] **Cetak Label Thermal** (1 tombol `Cetak Label`, 4 pilihan ukuran `50x30`, `40x30`, `60x40`, `100x50` mm) dan **Cetak Dokumen A4** terbuka bersih tanpa error.
- [ ] **Final QC, Rework, Karantina Reject & Uap Fleksibel** berfungsi sesuai alur baru tanpa larangan uap Grade B atau input ganda.
- [ ] **Tombol `Panduan Alur Lengkap`** di Dashboard dapat dibuka oleh seluruh 6 peran dalam 1 klik dengan 3 tab rapi di layar HP maupun Mac.
- [ ] **Privasi 6 Peran** terjaga (`Owner` & `Admin Finance` melihat nominal Rp; 4 peran operasional `0%` Rp).
- [ ] **Rekonsiliasi Valuasi Aset** menampilkan **`Selisih Rp 0`**.

---

## 5. Alur Promosi Resmi (`staging` -> `main` Fast-Forward Only)

Lakukan promosi ke domain produksi `https://alora-garment.vercel.app` **HANYA SETELAH G menyetujui secara eksplisit** hasil uji banding di iPhone dan Mac:

```bash
# 1. Pastikan lokal sinkron dengan remote
git fetch origin --tags

# 2. Pindah ke branch main dan pastikan main masih tepat di origin/main
git checkout main
git pull --ff-only origin main

# 3. Promosikan staging ke main dengan fast-forward ONLY (tanpa merge commit liar)
git merge --ff-only staging

# 4. Verifikasi akhir sebelum push ke produksi
npm run typecheck && npm test -- --run && npm run build

# 5. Push ke origin/main -> Vercel otomatis build & rilis ke alora-garment.vercel.app
git push origin main
```

> Setelah push selesai, pantau tab **Deployments** pada project `alora-garment` hingga status **Ready**, lalu lakukan 1 kali pengecekan cepat di `https://alora-garment.vercel.app`.

---

## 6. Skema Rollback 2-Tingkat (< 30 Detik)

Apabila setelah promosi ditemukan kendala apa pun di produksi (`alora-garment.vercel.app`), kembalikan layanan segera menggunakan 2 tingkat berikut:

### Tier 1: Vercel Dashboard Instant Rollback (~10 Detik, Tanpa Rebuild)

Gunakan ini **pertama kali** saat butuh pemulihan seketika:

1. Buka **Vercel Dashboard** -> pilih project **`alora-garment`**.
2. Masuk ke tab **Deployments**.
3. Temukan deployment produksi terakhir yang stabil dengan commit **`3bea767`** (atau tag `v1.0-stable-3bea767`).
4. Klik menu tiga titik (`...`) di sebelah kanan baris deployment tersebut -> klik **Instant Rollback**.
5. Konfirmasi rollback. Dalam **~10 detik**, domain `https://alora-garment.vercel.app` langsung diarahkan ulang ke artefak build `3bea767` tanpa menunggu proses build ulang.

### Tier 2: Pemulihan Repositori Git ke `v1.0-stable-3bea767`

Setelah layanan aman via Tier 1, rapikan branch `main` di Git agar push berikutnya tidak kembali menaikkan commit yang bermasalah. Pilih salah satu metode sesuai kondisi:

#### Metode 2A (Aman / Non-Destruktif - Disarankan bila riwayat harus dipertahankan):
Membuat commit balik (`revert`) yang membatalkan perubahan di atas `v1.0-stable-3bea767` tanpa menulis ulang sejarah Git:

```bash
git fetch origin --tags
git checkout main
git pull --ff-only origin main

# Batalkan seluruh commit setelah v1.0-stable-3bea767 menjadi 1 commit rollback bersih
git revert --no-commit v1.0-stable-3bea767..HEAD
git commit -m "revert: rollback produksi ke baseline stabil v1.0-stable-3bea767"
git push origin main
```

#### Metode 2B (Reset Terkendali - Kembali Tepat ke SHA `3bea767`):
Digunakan hanya bila G ingin `origin/main` menunjuk persis kembali ke commit `3bea767` (dengan perlindungan `--force-with-lease` agar tidak menimpa commit orang lain secara tidak sengaja):

```bash
git fetch origin --tags
git checkout main
git reset --hard v1.0-stable-3bea767

# Pastikan HEAD benar-benar di 3bea767 sebelum push
git rev-parse --short HEAD
git push --force-with-lease origin main
```

---

## 7. Ringkasan Aturan Pengaman (Guardrails)

1. **Dilarang keras push langsung ke `main`** sebelum lolos uji banding di `https://update-alora-garment.vercel.app` pada iPhone & Mac dan disetujui G.
2. **Dilarang memakai database produksi secara tidak sengaja** pada project staging; default awal wajib **Opsi 1 (Sandbox Lokal)**.
3. **Tag `v1.0-stable-3bea767`** wajib dijaga utuh dan tidak pernah dihapus sebagai titik kembali permanen.
4. **File sementara build** (`tsconfig.tsbuildinfo`, `.env.local`) tidak pernah di-stage atau di-commit ke Git.
