> **ARSIP — DOKUMEN LAMA (2026-12-17).** Dokumen ini tidak lagi menjadi acuan operasional aktif. Gunakan panduan di dalam aplikasi (tombol `? Panduan`) dan `AKUN_LOGIN_DAN_DEV.md`.

# DEMO & GO-LIVE READINESS — Alora Garment SIM

_Status per 2026-12-06 (mandat kesiapan demo G). Dokumen ini adalah paket "demo-ready": apa yang sudah siap hari ini, dan persisnya apa yang masih kurang untuk demo LIVE dengan data Supabase._

## Ringkasan status

| Jalur | Status | Catatan |
|---|---|---|
| Demo mode simulasi (lokal) | ✅ SIAP HARI INI | Aplikasi berjalan penuh tanpa kredensial apa pun: data simulasi terseed, semua modul & peran berfungsi. Cukup `npm run dev` (atau `npm run preview` dari build) di Mac. |
| Build statis produksi | ✅ SIAP | `npm run build` menghasilkan `dist/` yang bisa di-host di mana saja. |
| Hosting (Vercel) | ⚠️ KONFIG SIAP, DEPLOY BELUM | `vercel.json` (rewrite SPA) sudah ada di repo. Deploy membutuhkan akun Vercel yang terhubung ke repo — belum dilakukan (di luar mandat: tidak menyentuh akun pribadi G). Langkah deploy ada di bawah. |
| Supabase LIVE (login + data asli) | ❌ BELUM TERHUBUNG | Belum ada proyek Supabase untuk SIM ini: repo hanya memuat `.env.example` (placeholder), tidak ada `.env` berisi URL/anon key proyek. Skema `supabase/schema.sql` SIAP-APPLY (lihat penilaian di bawah). Yang kurang: satu proyek Supabase + langkah go-live di bawah. |

## Cara aplikasi memilih mode

`src/services/supabaseClient.ts`: bila `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` terisi nilai asli (bukan placeholder), `isSupabaseConfigured = true` dan aplikasi memakai Supabase (Auth + Postgres + RLS). Bila tidak, aplikasi berjalan dalam mode simulasi lokal penuh. Tidak ada perubahan kode yang diperlukan untuk berpindah mode — cukup variabel env + rebuild.

## Penilaian `supabase/schema.sql` (siap-apply)

- 27 tabel `CREATE TABLE IF NOT EXISTS`, extension `pgcrypto`, fungsi `current_user_role()` & `has_capability()` (SECURITY DEFINER), RLS diaktifkan untuk seluruh 27 tabel via blok DO, 43+ policy mencakup 6 peran. Skema di repo adalah versi TERKINI (sudah termasuk enum status SPK `partial_warehouse`/`completed` + kolom `completed_at`, dan policy waste_logs berbasis `has_capability('admin_produksi')` — hasil putaran perbaikan drift 2026-12-06, commit `058b684`).
- **Catatan apply:** policy ditulis sebagai `CREATE POLICY` tanpa guard `DROP IF EXISTS` — skrip ini dirancang untuk **sekali apply di proyek baru/kosong**. Menjalankannya ulang di proyek yang sama akan berhenti pada policy duplikat; untuk re-apply, drop policy terkait dulu atau reset skema `public`.
- Skema TIDAK memuat seed data master/transaksi dan TIDAK membuat user Auth — keduanya langkah go-live terpisah (di bawah), sesuai desain (data simulasi hanya untuk mode lokal).
- **Bila skema versi lama pernah di-apply** di suatu proyek uji: jangan apply ulang penuh; jalankan potongan SQL migrasi idempoten di `G_Rise_Alora_Empire/DRIFT_FIX.md` §2 Tugas A5 (constraint status SPK + policy waste_logs).

## Langkah go-live Supabase (untuk G / saat serah terima klien)

1. Buat proyek Supabase baru (organisasi milik G/klien) — catat **Project URL** dan **anon public key** (Settings → API).
2. SQL Editor → tempel seluruh isi `supabase/schema.sql` → Run (sekali, di proyek kosong).
3. Authentication → Users: buat akun login staf (email + password) untuk setiap pengguna nyata.
4. Untuk setiap user, insert baris `public.profiles` dengan `id` = UUID user Auth tersebut, `email`, `full_name`, dan `role` salah satu dari: `owner`, `admin_finance`, `koordinator_produksi`, `admin_gudang`, `admin_produksi`, `admin_inventory` (kapabilitas tambahan opsional via `extra_capabilities`).
5. Isi data master awal (model, jenis/motif kain, pekerja) lewat UI aplikasi setelah login pertama sebagai Owner, atau via SQL.
6. Salin `.env.example` menjadi `.env`, isi `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` dari langkah 1. (`.env` ter-gitignore — jangan commit.)
7. `npm run build` ulang (atau set env yang sama di dashboard hosting) → verifikasi: login dengan akun staf, cek RLS per peran (Owner melihat finansial; Koordinator tanpa Rp; Admin Produksi PIC tunggal waste), dan satu rantai transaksi ujung-ke-ujung.

## Langkah deploy hosting (Vercel)

1. Di akun Vercel (milik G/klien): Import repo `egifauzi/alora-garment-sim`.
2. Framework preset: **Vite**; build command `npm run build`; output `dist`. `vercel.json` di repo sudah mengatur rewrite SPA ke `index.html`.
3. Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (hanya bila go-live Supabase; kosongkan untuk demo mode simulasi publik).
4. Deploy → dapat URL demo. Alternatif setara: Netlify / Cloudflare Pages dengan aturan rewrite yang sama (`/* → /index.html`, status 200).

## Checklist demo ke klien (mode simulasi — bisa jalan sekarang)

- [ ] `npm run dev` di Mac, buka `http://localhost:5173` (atau build + `npm run preview`).
- [ ] Login peran Owner (Pak Salas) via pemilih peran DEV untuk tur finansial; ganti peran untuk menunjukkan RBAC (Koordinator tanpa angka Rp, dsb.).
- [ ] Tunjukkan baseline simulasi: Total Aset Rp19.834.200 / 150 unit / Selisih Rp 0 di Dashboard & Laporan Rekonsiliasi.
- [ ] Jalankan rantai E2E singkat: GRN kain → scan-in rak → terbit SPK → scan-out → cutting → bagi garapan jahit → kancing → Final QC → uap → scan-in FG → kirim.
- [ ] Setelah demo, pulihkan keadaan awal dengan tombol DEV **"Muat Data Simulasi"**.

## Yang TIDAK dilakukan dalam mandat ini (sesuai batas G)

- Tidak membuat akun Supabase/Vercel dan tidak menyentuh akun pribadi G — pembuatan proyek & deploy adalah tindakan pemilik akun.
- Tidak ada kredensial asli di repo; `.env.example` hanya placeholder.
