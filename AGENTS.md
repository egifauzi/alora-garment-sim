# Alora Garment SIM — Project Rules

## Commands
- `npm run dev` — Start Vite dev server
- `npm run typecheck` — Run `tsc -b --noEmit` (must exit 0)
- `npm test -- --run` — Run Vitest + fast-check suite
- `npm run build` — Production build check

## File Modularity & Code Standards
- Every `.ts` and `.tsx` file MUST stay `<= 400` lines. Split types, pure domain engines, seed records, store actions, and UI sub-panels cleanly.
- Use strict TypeScript (`noImplicitAny`, `strictNullChecks`). Zero `any` in domain or store APIs.
- All monetary figures use rational precision mid-calculation and render with `font-mono tabular-nums`.
- All timestamps and date cutoffs operate in `Asia/Jakarta` (`UTC+7`). Never hardcode weekly cutoff days (Waste/Majun sales and Payroll periods accept arbitrary dates).

## Brand, Calibrated Atelier Glass & Anti-AI-Slop UI Contract
- Brand identity: **Alora Garment** (`Tasikmalaya, Jawa Barat`, editable in Company Settings). Zero legacy brand strings anywhere in code, seed data, or comments.
- Official palette:
  - Deep Navy `#0B1D3A` (`bg-alora-navy`, primary headers, executive banner, primary CTA)
  - Brushed Gold `#B5895A` / `#D4AF7A` (`text-alora-gold`, crest, active indicator, executive KPI accents)
  - Warm Stone `#EAE6DD` & Linen `#F5F3EC` (`bg-alora-stone`, `bg-alora-linen`)
  - Crisp White `#FFFFFF` data tables & forms with `1px solid #C8C1B2` card borders and `#928A7A` interactive control borders
- **Calibrated 4-Surface Atelier Glass Policy**:
  - Permitted ONLY on layered hero/overlay/sticky surfaces via `.alora-glass-dark` (3D splash plaque, login/executive hero overlays), `.alora-glass-linen` (sticky top tab bar), and `.alora-scrim-frost` (modal backdrops), backed by `@supports`, `prefers-reduced-transparency`, `prefers-reduced-motion`, and `@media print` fallbacks in `src/index.css`.
  - Keep dense ERP data tables, form inputs, and print sheets crisp solid `#FFFFFF`.
  - Forbidden: purple/violet/fuchsia/neon gradients, decorative blobs, emojis in `.tsx` UI chrome, developer jargon in visible copy, or unguarded destructive resets.

## 6-Role RBAC & Financial Privacy
1. `owner`: Full valuation, HPP/tariffs, Payroll toggle, user roles & `extra_capabilities`. Read-only on floor scans.
2. `admin_finance`: Full valuation, COGS, supplier return settlements, pending invoice prices, flexible Payroll runs.
3. `koordinator_produksi`: Multi-Motif SPKs, physical Master Models, Min-Stock Alerts & full physical WIP (`0%` Rp visibility).
4. `admin_gudang`: Raw Fabric GRN (`rollYards` + repeat-order motif rules), thermal QR labels, Scan-In/Out, Supplier Return, Dual-Mode FG (`batch` | `per_pcs`). Valuation/HPP hidden.
5. `admin_produksi`: Cutting matrix, Cutting Exception Scan -> `Rak Retur`, `Cadangan Permak` (m), `Waste/Majun` (Kg + flexible sale), Sewing, Buttoning (`titik_kancing > 0`), Final QC, Steam (`0%` Rp visibility).
6. `admin_inventory`: Accessories & Spareparts In/Out (`spk` | `umum`), `return_from_spk`, Stock Opname (`extra_capabilities` allows granting `admin_inventory` to `admin_gudang`).

## Komunikasi untuk G, Terminologi & Verifikasi Bukti
- **Bahasa Pabrik Polos untuk G:** Saat menjelaskan temuan, bug, atau keputusan kepada G (di chat maupun ringkasan `SELIR_UPDATE`), gunakan Bahasa Indonesia operasional yang sederhana + 1 contoh kasus konkret. Jangan buang jargon/nama fungsi internal ke kalimat utama untuk G; simpan detail kode di bagian teknis terpisah.
- **Larangan Kata "Karantina":** Jangan gunakan kata `"Karantina"` pada teks layar UI, PDF, atau laporan untuk G. Gunakan **`Retur Supplier` / `Rak Retur`** (`BP-RETUR-*`) untuk kain cacat supplier, dan **`Area Reject`** (`BP-REJECT-*`) untuk baju gagal total QC. (Kunci tipe internal lama boleh dipertahankan demi kompatibilitas snapshot database.)
- **Fakta Meeting Berbasis Sumber Primer:** Bila membahas atau diuji soal ucapan klien (Pak Salas / Pak Amin), wajib periksa rekaman/transkrip asli yang tersedia di Mac dan kutip menit/sumber pastinya — jangan mengandalkan asumsi atau ringkasan sekunder, dan jangan jadi *yes-man* bila data menunjukkan nuansa berbeda. **Abaikan ucapan pribadi G soal ketidaksanggupan/keraguan tahap awal** di rekaman lama; patokan kebutuhan sistem dan acuan penyesuaian harga hanya dari kebutuhan klien, PKS cetak, dan persetujuan klien sendiri.
- **Tombol Berpasangan Mobile Wajib Horizontal (`row`):** Pada layar ponsel `360–390px`, pasangan 2 tombol aksi pendek (mis. `+ Tambah Motif` / `Batalkan SPK`, `Ubah Target` / `Hapus Motif`, tombol aksi hero, footer modal 2 tombol pendek) **wajib sejajar horizontal** memakai `grid grid-cols-2 gap-1.5 sm:flex sm:w-auto` dengan `min-w-0 justify-center whitespace-nowrap` dan padding/teks kompak mobile (`px-2 text-[0.6875rem] sm:px-3 sm:text-xs`). Hindari `flex-wrap`, `sm:flex-row`, atau `min-[390px]:grid-cols-2` yang membuat tombol jatuh bertumpuk dengan ruang kosong di kanan, tipiskan padding bersarang mobile (`p-2.5 sm:p-3.5`), dan verifikasi `top` sejajar di viewport `375px` & `390px` setiap kali mengubah UI.
- **Matriks QA Viewport Wajib:** Setiap perubahan UI wajib diverifikasi pada bilah atas seluruh 6 peran di lebar `360px`, `375px`, dan `390px`, gulir penuh Dashboard Owner di `375x812`, serta orientasi lanskap `812x375` dan `844x390` (selain desktop `1280x800`), dengan syarat `0px` pemotongan wordmark, `0` blok teks tergencet, `0` overflow horizontal, dan `0` error konsol.
- **Larangan Teks Terpotong Polos (`truncate` / `line-clamp-`):** Dilarang memakai kelas Tailwind `truncate` atau `line-clamp-*` secara langsung pada label/teks terlihat di `src/features/` dan `src/components/`. Label 1 baris (tombol, dropdown `AloraSelect`, judul/subjudul kartu, nama penjahit/model/motif, kode, lokasi rak) wajib memakai `OverflowMarqueeText` (hanya bergerak bila `scrollWidth > clientWidth`, rata tengah saat muat, jeda saat hover/fokus, dan hormati `prefers-reduced-motion`). Catatan/deskripsi multi-baris wajib turun baris penuh (*wrap*) tanpa elipsis `...`. Dijaga otomatis oleh tes regresi Vitest.
- **Definisi `All Size` (Eksklusif — Bukan `MIX`):** `ALL` / `All Size` berarti **satu ukuran standar (*One Size Fits All*)**, bukan campur/acak `S–XL`. Satu `SpkMotifItem` wajib memilih salah satu secara eksklusif (`Seri S–XL` atau `All Size — 1 Ukuran`). Tampilkan label `All Size` (bukan `Size ALL` dan jangan pernah jatuh ke `MIX`) dari Cutting, Bagi Garapan, Oper, QC, Steam (default otomatis `ALL`, sembunyikan `MIX`), hingga Stiker QR dan Gudang Jadi. `MIX (Campur)` khusus untuk karung batch gabungan beberapa ukuran `S–XL`.
- **Stiker QR Thermal Nol Potong (Layar & PDF Bagikan):** Kertas tidak bisa bergerak/marquee. Semua stiker thermal (`40×30`, `50×30`, `60×40`, `100×50 mm`) — baik pratinjau/cetak browser (`ThermalLabelModal.tsx`) maupun PDF Bagikan iOS (`thermalPdfShare.ts`) — wajib bebas `...` dengan pembungkusan multi-baris + pengecilan huruf otomatis bertingkat. Semua builder produk jadi (batch `ALR-B`, satuan `ALR-U`, Steam/QC, Grade B) dan roll kain (`ALR-R`) wajib menyertakan model, motif, dan warna (`colorVariant`) secara utuh, serta pratinjau mobile berskala pas layar tanpa memotong tepi kartu.
