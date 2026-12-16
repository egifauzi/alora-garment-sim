import React, { useRef, useState } from 'react';
import { ArrowDown, BookOpen, CheckCircle2, GitBranch, Layers, Shield, Users, X } from 'lucide-react';
import { useModalDialogA11y } from '../../hooks/useModalDialogA11y';

export interface WholeSystemFlowModalProps {
  open: boolean;
  onClose: () => void;
}

type GuideTabId = 'alur' | 'peran' | 'kasus';
type PhaseFilter = 'semua' | 'hulu' | 'produksi' | 'hilir';
type StagePhase = Exclude<PhaseFilter, 'semua'>;

// [num, phase, phaseLabel, title, actor, input, output, branch]
type StageRow = readonly [string, StagePhase, string, string, string, string, string, string];
// [role, canSeeRp, rpLabel, modules, scope]
type RoleRow = readonly [string, boolean, string, string, string];
// [party, bridge, interaction, evidence]
type NonUserRow = readonly [string, string, string, string];
// [num, tag, title, situation, steps, outcome]
type CaseRow = readonly [string, string, string, string, readonly string[], string];

const FLOW_STAGES: readonly StageRow[] = [
  ['01', 'hulu', 'Hulu Kain', 'Kedatangan Kain & GRN', 'Supplier (Non-User) -> Admin Gudang',
    'Supplier, bahan, motif, panjang yard/roll, harga beli atau status Menunggu Nota.',
    'Data roll resmi beserta kode QR unik per roll (ALR-R-*).',
    'Jika nota belum datang, aktifkan Menunggu Nota agar kain tetap bisa diproses fisik sambil menunggu Finance.'],
  ['02', 'hulu', 'Hulu Kain', 'Cetak & Tempel Label Roll', 'Admin Gudang',
    'Daftar roll GRN dan 4 pilihan ukuran stiker thermal (50x30, 40x30, 60x40, 100x50 mm).',
    'Stiker QR roll tercetak dan ditempel langsung pada ujung fisik setiap roll kain.',
    'Label bisa dicetak ulang kapan saja dari daftar roll jika stiker rusak atau lepas di rak.'],
  ['03', 'hulu', 'Hulu Kain', 'Scan Masuk Rak Gudang Kain', 'Admin Gudang (dan Admin Finance bila Menunggu Nota)',
    'Scan QR roll lewat kamera HP atau scanner USB lalu pilih lokasi rak (RAK-A1 dst).',
    'Status roll menjadi Di Rak dan siap dipakai SPK; Finance lengkapi harga jika Menunggu Nota.',
    'Roll yang belum di-scan masuk tetap berada di antrean scan agar lokasi rak fisik selalu akurat.'],
  ['04', 'hulu', 'Hulu Kain', 'Terbit SPK Multi-Motif & Model', 'Koordinator Produksi',
    'Pilih model katalog, titik kancing, daftar motif kain, dan target roll per motif.',
    'SPK aktif terbit dan langsung muncul di Monitor SPK Dashboard Admin Gudang.',
    'SPK mendukung banyak motif sekaligus dan target roll dapat disesuaikan selama seri aktif.'],
  ['05', 'hulu', 'Hulu Kain', 'Scan Keluar ke Meja Gelar', 'Admin Gudang',
    'Pilih SPK tujuan lalu scan QR roll sesuai motif yang diminta SPK.',
    'Status roll berubah ke Di Meja Cutting dan masuk nilai WIP produksi SPK.',
    'Roll cacat saat gelar masuk Karantina Retur + Surat Jalan Retur; roll utuh lain bisa kembali ke rak 2 tahap, dialihkan ke SPK lain, atau ditahan di ruang produksi.'],
  ['06', 'produksi', 'Produksi & QC', 'Gelar, Cutting, Permak & Majun', 'Admin Produksi',
    'Matriks hasil potong per motif & ukuran (ALL/S/M/L/XL), cadangan permak (m), limbah majun (kg) + jual majun.',
    'Kuota pcs hasil potong terkunci per ukuran, cadangan permak tercatat, majun siap dijual pada tanggal bebas.',
    'Aksesoris pendukung SPK (benang, resleting, kancing) dikeluarkan Admin Inventory sesuai kebutuhan.'],
  ['07', 'produksi', 'Produksi & QC', 'Bagi Garapan Jahit & Kancing', 'Admin Produksi -> Penjahit / CMT / Tukang Kancing (Non-User)',
    'Pembagian kuota pcs per penjahit, oper garapan bila perlu, dan catat kancing bila titik_kancing > 0.',
    'Progres garapan jahit & kancing terlacak per pekerja sebagai dasar perhitungan upah borongan.',
    'Jika model tanpa kancing (titik_kancing = 0), tahap kancing dilewati otomatis.'],
  ['08', 'produksi', 'Produksi & QC', 'Final QC per Pcs & Ukuran', 'Admin Produksi',
    'Barang jahit masuk fisik langsung ke QC tanpa scan; input per ukuran per penjahit: Grade A, Grade B, Rework, Reject.',
    'Hasil sortir kualitas tercatat akurat per penjahit, motif, dan ukuran secara real-time.',
    'Grade A dan Grade B langsung membentuk batch QR siap gudang; Rework dan Reject dipisah ke jalur fisik khusus.'],
  ['09', 'produksi', 'Produksi & QC', 'Label QR per Ukuran & Uap Fleksibel', 'Admin Produksi -> Bagian Uap & Packing (Non-User)',
    'Sistem langsung membuat 1 Batch QR per Ukuran & Grade dari Final QC lalu cetak label sekali klik.',
    'Label ditempel di ikatan/polybag; uap fisik dilakukan fleksibel di lantai tanpa input ulang sistem.',
    'Grade B tetap boleh diuap secara fisik sesuai kebutuhan model tanpa larangan kaku maupun double-entry.'],
  ['10', 'produksi', 'Produksi & QC', 'Siklus Rework & Karantina Reject Fisik', 'Admin Produksi & Admin Finance',
    'Rework kembali fisik ke penjahit (bukan stok, belum upah) lalu diperiksa ulang; Reject dicatat di KARANTINA-REJECT.',
    'Rework lulus naik A / turun B / Reject tanpa bayar ganda; Reject tercatat lokasi fisik & status disposisi.',
    'Disposisi Reject (Diambil Penjahit / Majun-BS) memberi pengingat langsung ke Finance saat koreksi upah.'],
  ['11', 'hilir', 'Hilir & Keuangan', 'Scan Masuk & Stok Gudang Jadi', 'Admin Gudang',
    'Scan QR batch/polybag masuk rak FG-A1 atau FG-GRADE-B.',
    'Stok siap jual tersortir akurat per model, motif, ukuran, dan grade (mode batch maupun per_pcs).',
    'Riwayat setiap batch/unit dapat diperiksa langsung kapan saja lewat pindai QR cepat.'],
  ['12', 'hilir', 'Hilir & Keuangan', 'Pengiriman Marketplace/Grosir & Payroll Zero-Leak', 'Admin Gudang -> Marketplace/Grosir/Pasar (Non-User); Admin Finance & Owner',
    'Pengiriman stok keluar, koreksi Grade B/Reject, Payroll borongan periode fleksibel, dan Valuasi Aset.',
    'Stok keluar tercatat, slip upah terbit akurat, dan Valuasi Aset menjaga konservasi Selisih Rp 0.',
    'Retur pelanggan masuk kembali lewat QC pemeriksaan ulang agar hanya unit layak yang kembali ke stok ready.'],
];

const SYSTEM_ROLES: readonly RoleRow[] = [
  ['Owner', true, '100% Rp Terbuka', 'Semua Modul & Pengaturan', 'Valuasi aset, HPP/tarif, toggle Payroll, kelola akun & extra_capabilities. Read-only pada scan lantai.'],
  ['Admin Finance', true, '100% Rp Terbuka', 'Dashboard, Gudang Kain (Nota), Valuasi, Payroll', 'Lengkapi harga Menunggu Nota, tutup retur supplier, hitung COGS/HPP, koreksi Grade B/Reject, dan jalankan Payroll fleksibel.'],
  ['Koordinator Produksi', false, '0% Rp (Fisik Saja)', 'Dashboard, Perencanaan SPK, Monitor Gudang, Produksi & Aksesoris', 'Terbitkan SPK Multi-Motif, kelola Master Model fisik, pantau Min-Stock Alerts, dan kawal seluruh WIP fisik.'],
  ['Admin Gudang', false, '0% Rp (Fisik Saja)', 'Dashboard, Gudang Kain, Gudang Jadi (+ Aksesoris via extra_capabilities)', 'Input GRN kain, cetak label 4 ukuran, Scan-In/Out, Surat Jalan Retur, Dual-Mode FG (batch/per_pcs), dan kirim Marketplace/Grosir.'],
  ['Admin Produksi', false, '0% Rp (Fisik Saja)', 'Dashboard, Perencanaan SPK, Produksi & Final QC', 'Scan hasil gelar cacat, matriks cutting, permak, majun, bagi jahit/kancing, Final QC, siklus Rework, dan karantina Reject.'],
  ['Admin Inventory', false, '0% Rp (Fisik Saja)', 'Dashboard, Aksesoris & Sparepart', 'Kelola masuk/keluar aksesoris & sparepart (SPK atau umum), retur dari SPK, serta Stock Opname.'],
];

const NON_USER_PARTIES: readonly NonUserRow[] = [
  ['Supplier Kain & Aksesoris', 'Admin Gudang, Admin Inventory, Admin Finance', 'Mengirim roll kain/aksesoris, menerbitkan nota harga, menerima retur fisik cacat, atau mengirim pengganti lewat GRN baru.', 'Surat Jalan Datang, Nota Pembelian, Surat Jalan Retur A4.'],
  ['Penjahit / CMT / Tukang Kancing', 'Admin Produksi & Admin Finance', 'Menerima kuota potongan, menyetor hasil jahit langsung ke meja QC, memperbaiki Rework, dan menerima upah borongan.', 'Catatan Garapan SPK, Rekap Final QC, Slip Payroll.'],
  ['Bagian Uap & Packing', 'Admin Produksi -> Admin Gudang', 'Menerima barang lulus Final QC berlabel QR per ukuran & grade, menguap fleksibel, dan mengemas polybag tanpa login.', 'Stiker QR Batch per Ukuran & Grade untuk Scan-In Gudang Jadi.'],
  ['Marketplace / Grosir / Pasar', 'Admin Gudang (dan Admin Produksi bila retur)', 'Menerima pengiriman barang jadi dari Gudang Jadi serta mengirim retur pelanggan jika ada kendala kualitas.', 'Catatan Pengiriman Keluar & Form Retur Pelanggan.'],
];

const FIELD_CASES: readonly CaseRow[] = [
  ['01', 'K-14 Zero-Leak', 'Roll Cacat di Meja Gelar -> Karantina Retur & Pemotongan Nilai Aset',
    'SPK memakai 2 roll Polkadot Navy (masing-masing 80 yd x Rp 40.000/yd). Saat gelar Roll 1, 20 yd layak potong dan 60 yd belang pabrik. Roll 2 masih utuh.',
    ['Admin Produksi scan Roll 1: catat 60 yd cacat -> status Karantina Retur, SPK otomatis Ditunda (Kain Cacat).',
      'Roll 2 utuh dipilih Dikembalikan ke Rak lalu di-scan terima Admin Gudang (Serah Terima 2 Tahap) kembali ke RAK-A1.',
      'Gudang Kain kirim fisik 60 yd via Surat Jalan Retur; Finance tutup dokumen retur atau catat refund.'],
    '60 yd cacat (Rp 2.400.000) langsung keluar dari nilai aset buku (non-aset); 20 yd terpakai (Rp 800.000) masuk WIP SPK; Roll 2 (Rp 3.200.000) utuh di rak. Selisih Rp 0.'],
  ['02', 'Menunggu Nota', 'Harga Kain Menunggu Nota -> Pelunasan Finance Tanpa Tahan Produksi',
    '3 roll Rayon Twill (total 240 yd) datang pagi hari, namun nota harga resmi supplier baru tiba sore hari.',
    ['Admin Gudang input GRN dengan status Harga Menunggu Nota, cetak 3 stiker QR 50x30 mm, lalu scan masuk RAK-B2.',
      'Produksi tetap berjalan normal: SPK terbit dan kain langsung bisa di-scan keluar ke Meja Gelar.',
      'Saat nota tiba (Rp 35.000/yd = Rp 8.400.000), Admin Finance melengkapi harga pada panel Menunggu Nota.'],
    'Valuasi stok rak dan HPP SPK yang memakai roll tersebut otomatis terkalkulasi ulang secara akurat dengan Selisih Rp 0.'],
  ['03', 'Siklus Rework', 'Rework 2 Pcs Size M -> 1 Grade A & 1 Grade B Tanpa Bayar Ganda',
    'Penjahit A menyetor 10 pcs Size M ke meja Final QC: 8 pcs Grade A mulus dan 2 pcs jahitan kerah meleset (Rework).',
    ['Admin Produksi input Final QC: 8 Grade A, 0 Grade B, 2 Rework, 0 Reject. Hanya 8 pcs Grade A masuk antrean FG & upah.',
      '2 pcs Rework kembali fisik ke Penjahit A (bukan stok FG, belum masuk upah; kain permak dicatat 0 m atau sesuai aktual).',
      'Setelah diperbaiki, pemeriksaan ulang Rework mencatat 1 pcs naik Grade A dan 1 pcs turun Grade B.'],
    'Total akhir Penjahit A tepat 9 Grade A + 1 Grade B = 10 pcs tanpa upah ganda; label QR terbentuk rapi per ukuran & grade.'],
  ['04', 'Karantina Reject', 'Reject 1 Pcs Size XL -> Lokasi KARANTINA-REJECT & Disposisi',
    'Pada sortir Final QC Size XL Penjahit B, ditemukan 1 pcs sobek fatal pisau obras dan tidak dapat diperbaiki.',
    ['Admin Produksi mencatat 1 pcs Reject; unit otomatis tercatat pada lokasi fisik KARANTINA-REJECT dan diblokir dari stok FG.',
      'Status disposisi fisik diperbarui menjadi Diambil Penjahit atau dipindahkan ke Majun-BS.',
      'Saat Payroll ditutup, banner koreksi Finance otomatis menampilkan pengingat 1 pcs Reject atas nama Penjahit B.'],
    'Unit reject tidak mungkin tercampur ke rak siap jual, posisi fisiknya jelas, dan potongan upah terverifikasi objektif.'],
  ['05', 'Uap Fleksibel', 'Uap Fisik Fleksibel di Lantai Tanpa Double-Entry Sistem',
    'Hasil Final QC menghasilkan 24 pcs Size L Grade A dan 4 pcs Size L Grade B yang keduanya tetap diuap sebelum dikemas.',
    ['Saat Final QC disimpan, sistem langsung membuat 1 Batch QR L-Grade A (24 pcs) dan 1 Batch QR L-Grade B (4 pcs).',
      'Admin Produksi cetak stiker QR sekali klik lalu menyerahkan fisik ke Bagian Uap & Packing.',
      'Bagian Uap & Packing menguap dan mengemas kedua grade sesuai kebutuhan lantai tanpa login atau input ulang di aplikasi.'],
    'Admin Gudang langsung men-scan masuk 2 batch tersebut ke rak FG-A1 & FG-GRADE-B. Cepat di lantai, nol kerja input ganda.'],
];

const TABS: ReadonlyArray<{ id: GuideTabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'alur', label: 'Alur 12 Tahap (Hulu - Hilir)', icon: Layers },
  { id: 'peran', label: '6 Peran User & 4 Pihak Non-User', icon: Users },
  { id: 'kasus', label: '5 Skenario Kasus Lapangan', icon: GitBranch },
];

const PHASE_FILTERS: ReadonlyArray<{ id: PhaseFilter; label: string }> = [
  { id: 'semua', label: 'Semua (12)' },
  { id: 'hulu', label: 'Hulu Kain (01-05)' },
  { id: 'produksi', label: 'Produksi & QC (06-10)' },
  { id: 'hilir', label: 'Hilir & Keuangan (11-12)' },
];

export const WholeSystemFlowModal: React.FC<WholeSystemFlowModalProps> = ({ open, onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>('alur');
  const [phaseFilter, setPhaseFilter] = useState<PhaseFilter>('semua');
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalDialogA11y({ open, containerRef: dialogRef, onClose });
  if (!open) return null;

  const visibleStages = phaseFilter === 'semua' ? FLOW_STAGES : FLOW_STAGES.filter((s) => s[1] === phaseFilter);

  return (
    <div
      className="alora-scrim-frost no-print fixed inset-0 z-[85] flex items-end justify-center p-0 sm:items-center sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Panduan Alur Sistem Lengkap Alora Garment"
        tabIndex={-1}
        className="alora-modal-enter flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border border-alora-border bg-white shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-alora-gold/25 bg-alora-navy px-4 py-3.5 text-white sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-alora-gold-light">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>Panduan Operasional Alora Garment</span>
            </div>
            <h2 className="font-display mt-0.5 text-base font-bold text-white sm:text-lg">
              Alur Sistem Lengkap: Supplier hingga Marketplace
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup panduan alur sistem" className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div role="tablist" aria-label="Bagian panduan alur sistem" className="flex flex-wrap gap-2 border-b border-alora-border bg-alora-linen px-4 py-2.5 sm:px-6">
          {TABS.map(({ id, label, icon: Icon }) => {
            const selected = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(id)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  selected ? 'border-alora-navy bg-alora-navy text-white shadow-2xs' : 'border-alora-border bg-white text-[#14171A] hover:border-alora-gold'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 shrink-0 ${selected ? 'text-alora-gold-light' : 'text-alora-gold-ink'}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto bg-alora-stone/55 p-4 sm:p-6">
          {activeTab === 'alur' && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-white p-3">
                <span className="text-xs font-semibold text-alora-muted">Saring fase operasional:</span>
                <div className="flex flex-wrap gap-1.5">
                  {PHASE_FILTERS.map((f) => (
                    <button key={f.id} type="button" onClick={() => setPhaseFilter(f.id)} className={`min-h-10 rounded-lg border px-3 py-1.5 text-xs font-semibold ${phaseFilter === f.id ? 'border-alora-gold bg-alora-gold-muted text-alora-gold-ink' : 'border-alora-border bg-alora-linen text-[#14171A] hover:border-alora-gold'}`}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                {visibleStages.map(([num, , phaseLabel, title, actor, input, output, branch], idx) => (
                  <React.Fragment key={num}>
                    <article className="rounded-xl border border-alora-border bg-white p-4 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-alora-navy text-xs font-bold tabular-nums text-alora-gold-light">{num}</span>
                          <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
                        </div>
                        <span className="rounded-full border border-alora-border bg-alora-linen px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{phaseLabel}</span>
                      </div>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {([['Pelaku', actor, false], ['Input', input, false], ['Output', output, false], ['Cabang / Kemungkinan', branch, true]] as const).map(([label, text, warn]) => (
                          <div key={label} className={`rounded-lg border p-2.5 ${warn ? 'border-alora-warning-border/70 bg-alora-warning-soft/80' : 'border-alora-divider bg-alora-linen'}`}>
                            <div className={`text-xs font-semibold ${warn ? 'text-alora-warning-ink' : 'text-alora-muted'}`}>{label}</div>
                            <p className="mt-0.5 text-xs leading-relaxed text-[#14171A]">{text}</p>
                          </div>
                        ))}
                      </div>
                    </article>
                    {idx < visibleStages.length - 1 && (
                      <div aria-hidden="true" className="flex justify-center py-0.5">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border border-alora-gold/45 bg-alora-linen text-alora-navy">
                          <ArrowDown className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'peran' && (
            <div className="space-y-5">
              <section>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-[#14171A]">
                    <Shield className="h-4 w-4 text-alora-gold-ink" />
                    <span>6 Pengguna Sistem (Memiliki Akun Login)</span>
                  </h3>
                  <span className="text-xs text-alora-muted">Privasi nominal Rupiah dipisahkan ketat per peran</span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {SYSTEM_ROLES.map(([role, canSeeRp, rpLabel, modules, scope]) => (
                    <article key={role} className="rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-display text-sm font-bold text-[#14171A]">{role}</h4>
                        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${canSeeRp ? 'border-alora-gold/50 bg-alora-gold-muted text-alora-gold-ink' : 'border-alora-info-border bg-alora-info-soft text-alora-info-ink'}`}>{rpLabel}</span>
                      </div>
                      <div className="mt-2 rounded-lg border border-alora-divider bg-alora-linen px-2.5 py-1.5 text-xs text-[#14171A]">
                        <span className="font-semibold text-alora-muted">Modul: </span>{modules}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-alora-muted">{scope}</p>
                    </article>
                  ))}
                </div>
              </section>

              <section>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display flex items-center gap-1.5 text-sm font-bold text-[#14171A]">
                    <Users className="h-4 w-4 text-alora-navy" />
                    <span>4 Pihak Non-Pengguna (Mitra Fisik Tanpa Login)</span>
                  </h3>
                  <span className="text-xs text-alora-muted">Serah terima dicatat penuh oleh pengguna penghubung</span>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {NON_USER_PARTIES.map(([party, bridge, interaction, evidence]) => (
                    <article key={party} className="rounded-xl border border-alora-border bg-white p-3.5 shadow-2xs">
                      <h4 className="font-display text-sm font-bold text-[#14171A]">{party}</h4>
                      <div className="mt-1.5 text-xs font-semibold text-alora-gold-ink">Penghubung: {bridge}</div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#14171A]">{interaction}</p>
                      <div className="mt-2 rounded-lg border border-alora-divider bg-alora-linen px-2.5 py-1.5 text-xs text-alora-muted">
                        <span className="font-semibold text-[#14171A]">Bukti Fisik: </span>{evidence}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'kasus' && (
            <div className="space-y-3">
              {FIELD_CASES.map(([num, tag, title, situation, steps, outcome]) => (
                <article key={num} className="rounded-xl border border-alora-border bg-white p-4 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-display inline-flex rounded-lg bg-alora-navy px-2 py-1 text-xs font-bold tabular-nums text-alora-gold-light">Kasus {num}</span>
                      <h3 className="font-display text-sm font-bold text-[#14171A]">{title}</h3>
                    </div>
                    <span className="rounded-full border border-alora-gold/45 bg-alora-gold-muted px-2.5 py-0.5 text-xs font-semibold text-alora-gold-ink">{tag}</span>
                  </div>
                  <p className="mt-2.5 rounded-lg border border-alora-divider bg-alora-linen p-2.5 text-xs leading-relaxed text-[#14171A]">
                    <span className="font-semibold text-alora-muted">Situasi: </span>{situation}
                  </p>
                  <ol className="mt-2.5 list-decimal space-y-1 pl-5 text-xs leading-relaxed text-[#14171A]">
                    {steps.map((step, i) => <li key={i}>{step}</li>)}
                  </ol>
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-alora-success-border bg-alora-success-soft p-2.5 text-xs leading-relaxed text-alora-success-ink">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-alora-success" />
                    <span><strong className="font-semibold">Hasil Stok & Buku Besar: </strong>{outcome}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-alora-border bg-alora-linen px-4 py-3 sm:px-6">
          <span className="text-xs text-alora-muted">Zona waktu WIB (Asia/Jakarta) • Konservasi buku besar Selisih Rp 0</span>
          <button type="button" onClick={onClose} className="min-h-10 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light">
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
};
