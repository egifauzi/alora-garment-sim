import React from 'react';
import { AlertTriangle, ArrowRight } from 'lucide-react';
import type { NavIntent, NavTabId, UserProfile } from '../../types';
import { formatQty, formatRp } from '../../utils/formatters';

export interface ExecutiveAssetBannerProps {
  companyName: string;
  currentUser: UserProfile | null;
  allowedTabs: NavTabId[];
  totalFactoryAssetRp: number;
  fabricAssetRp: number;
  accAssetRp: number;
  wipAssetRp: number;
  fgAssetRp: number;
  netShippedCogsRp: number;
  readyRollCount: number;
  readyYards: number;
  valuedFabricRollCount?: number;
  valuedFabricYards?: number;
  inventoryCount: number;
  cutPcs: number;
  preQcPcs: number;
  transitPcs: number;
  rejectPcs?: number;
  fgTotalPcs: number;
  fgGradeA: number;
  fgGradeB: number;
  shippedPcs: number;
  unitBalanced: boolean;
  onNavigateTab: (tab: NavTabId, intent?: NavIntent) => void;
}

export function computeReconciledSharePercents(
  values: readonly number[],
  total: number,
): string[] {
  const safeValues = values.map((v) => Math.max(0, Number.isFinite(v) ? v : 0));
  const sum = safeValues.reduce((acc, v) => acc + v, 0);
  if (!Number.isFinite(total) || total <= 0 || sum <= 0) {
    return values.map(() => '0%');
  }
  const exact = safeValues.map((v) => (v / sum) * 100);
  const floors = exact.map((e) => Math.floor(e));
  const remainder = 100 - floors.reduce((acc, f) => acc + f, 0);
  const order = exact
    .map((e, idx) => ({ idx, frac: e - floors[idx], val: safeValues[idx] }))
    .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : b.val !== a.val ? b.val - a.val : a.idx - b.idx));
  for (let i = 0; i < remainder && i < order.length; i += 1) {
    floors[order[i].idx] += 1;
  }
  return floors.map((f) => `${f}%`);
}

export const ExecutiveAssetBanner: React.FC<ExecutiveAssetBannerProps> = (p) => {
  const [fabricShare, accShare, wipShare, fgShare] = computeReconciledSharePercents(
    [p.fabricAssetRp, p.accAssetRp, p.wipAssetRp, p.fgAssetRp],
    p.totalFactoryAssetRp,
  );

  const totalValuedRolls = p.valuedFabricRollCount ?? p.readyRollCount;
  const totalValuedYards = p.valuedFabricYards ?? p.readyYards;
  const otherValuedRolls = Math.max(0, totalValuedRolls - p.readyRollCount);
  const fabricSubtext =
    otherValuedRolls > 0
      ? `${p.readyRollCount} siap rak • ${otherValuedRolls} masuk/gelar/transit (${formatQty(totalValuedYards, 'yd')})`
      : `${p.readyRollCount} roll siap (${formatQty(p.readyYards, 'yd')})`;
  const rejectPcs = p.rejectPcs ?? 0;
  const wipSubtext =
    rejectPcs > 0
      ? `${p.preQcPcs} WIP lantai + ${p.transitPcs} transit uap + ${rejectPcs} reject`
      : `${p.preQcPcs} WIP lantai + ${p.transitPcs} transit uap`;

  const pillars: Array<{
    title: string;
    amountRp: number;
    share: string;
    subtext: string;
    shareClass: string;
    subClass: string;
    targetTab: NavTabId;
    targetIntent?: NavIntent;
  }> = [
    {
      title: '1. Aset Kain Gudang',
      amountRp: p.fabricAssetRp,
      share: fabricShare,
      subtext: fabricSubtext,
      shareClass: 'text-alora-gold-light',
      subClass: 'text-[#E6DEC8]',
      targetTab: 'gudang_kain',
      targetIntent: { subTab: 'stok_masuk' },
    },
    {
      title: '2. Aksesoris & Part',
      amountRp: p.accAssetRp,
      share: accShare,
      subtext: `${p.inventoryCount} item aksesoris, kemasan & jarum`,
      shareClass: 'text-alora-gold-light',
      subClass: 'text-[#E6DEC8]',
      targetTab: 'aksesoris_sparepart',
      targetIntent: { subTab: 'daftar_barang' },
    },
    {
      title: '3. WIP & Transit Produksi',
      amountRp: p.wipAssetRp,
      share: wipShare,
      subtext: wipSubtext,
      shareClass: 'text-alora-gold-light',
      subClass: 'text-[#E6DEC8]',
      targetTab: 'produksi_cutting_jahit',
      targetIntent: { subTab: 'sewing_button' },
    },
    {
      title: '4. Barang Jadi Ready',
      amountRp: p.fgAssetRp,
      share: fgShare,
      subtext: `${p.fgGradeA} Grade A • ${p.fgGradeB} Grade B`,
      shareClass: 'text-alora-success-on-dark',
      subClass: 'text-alora-success-on-dark',
      targetTab: 'gudang_jadi',
      targetIntent: { subTab: 'stok_ready' },
    },
  ];

  return (
    <section className="relative overflow-hidden rounded-2xl border border-alora-gold/45 bg-alora-navy p-5 text-white shadow-sm sm:p-6">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 86% 16%, rgba(212, 175, 122, 0.24) 0%, transparent 52%), radial-gradient(circle at 12% 88%, rgba(181, 137, 90, 0.18) 0%, transparent 50%)',
        }}
      />
      <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.09]" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <defs>
          <pattern id="aloraExecBannerWeave" width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M0 18H36M18 0V36" stroke="#D4AF7A" strokeWidth="0.6" />
            <path d="M18 4L32 18L18 32L4 18Z" fill="none" stroke="#D4AF7A" strokeWidth="0.7" />
            <circle cx="18" cy="18" r="1.4" fill="#B5895A" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#aloraExecBannerWeave)" />
      </svg>

      <div className="relative z-10 flex flex-col gap-4 border-b border-white/12 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-lg font-semibold tracking-[-0.02em] text-alora-linen sm:text-xl">
            Total Nilai Aset Persediaan &amp; Produksi {p.companyName}
          </h1>
          <div className="alora-type-display-kpi font-display mt-1 break-words tabular-nums text-white">
            {formatRp(p.totalFactoryAssetRp, p.currentUser)}
          </div>
        </div>

        {p.allowedTabs.includes('laporan_valuasi') && (
          <button
            type="button"
            onClick={() => p.onNavigateTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset' })}
            className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-alora-gold/50 bg-alora-navy-light px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:border-alora-gold sm:w-auto sm:self-start lg:self-auto"
          >
            <span>Buka Laporan Valuasi &amp; HPP</span>
            <ArrowRight className="h-4 w-4 text-alora-gold-light" />
          </button>
        )}
      </div>

      {/* 4 Frosted Atelier Glass Asset Pillars */}
      <div className="alora-stagger relative z-10 mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 lg:gap-3.5">
        {pillars.map((pillar) => {
          const hasDirectTarget = p.allowedTabs.includes(pillar.targetTab);
          const hasValuationFallback =
            !hasDirectTarget && p.allowedTabs.includes('laporan_valuasi');
          const canJump = hasDirectTarget || hasValuationFallback;
          const resolvedTab: NavTabId = hasDirectTarget ? pillar.targetTab : 'laporan_valuasi';
          const resolvedIntent: NavIntent | undefined = hasDirectTarget
            ? pillar.targetIntent
            : { subTab: 'rekonsiliasi_aset' };
          const inner = (
            <>
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-alora-linen">
                <span className="min-w-0 break-words">{pillar.title}</span>
                <span className={`shrink-0 tabular-nums ${pillar.shareClass}`}>{pillar.share}</span>
              </div>
              <div className="font-display mt-1 break-words text-lg font-bold tracking-[-0.02em] tabular-nums text-white">
                {formatRp(pillar.amountRp, p.currentUser)}
              </div>
              <div className={`mt-0.5 break-words text-xs tabular-nums ${pillar.subClass}`}>{pillar.subtext}</div>
            </>
          );
          return canJump ? (
            <button
              key={pillar.title}
              type="button"
              onClick={() => p.onNavigateTab(resolvedTab, resolvedIntent)}
              className="alora-glass-dark alora-glass-dark-interactive min-w-0 rounded-xl p-3.5 text-left"
            >
              {inner}
            </button>
          ) : (
            <div key={pillar.title} className="alora-glass-dark min-w-0 rounded-xl p-3.5">
              {inner}
            </div>
          );
        })}
      </div>

      <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/12 pt-3.5 text-xs text-[#E6DEC8]">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span className="font-semibold text-alora-gold-light">Alur Unit SPK:</span>
          <span>{p.cutPcs} potong =</span>
          <span className="rounded bg-white/10 px-2 py-0.5">{p.preQcPcs} WIP</span>
          <span>+</span>
          <span className="rounded bg-white/10 px-2 py-0.5">{p.transitPcs} transit</span>
          {rejectPcs > 0 && (
            <>
              <span>+</span>
              <span className="rounded border border-alora-danger/50 bg-alora-danger/25 px-2 py-0.5 text-white">
                {rejectPcs} reject
              </span>
            </>
          )}
          <span>+</span>
          <span className="rounded bg-white/10 px-2 py-0.5">{p.fgTotalPcs} siap jual</span>
          <span>+</span>
          <span className="rounded bg-alora-success/25 px-2 py-0.5 text-alora-success-on-dark">
            {p.shippedPcs} terkirim (HPP {formatRp(p.netShippedCogsRp, p.currentUser)})
          </span>
        </div>

        {!p.unitBalanced &&
          (p.allowedTabs.includes('laporan_valuasi') ? (
            <button
              type="button"
              onClick={() => p.onNavigateTab('laporan_valuasi', { subTab: 'rekonsiliasi_aset' })}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-danger-on-dark/50 bg-alora-danger/30 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-alora-danger/45"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-danger-on-dark" />
              <span>Selisih Hitungan Potong</span>
              <span className="text-alora-danger-on-dark">• Periksa Rekonsiliasi</span>
            </button>
          ) : (
            <span
              role="alert"
              className="inline-flex items-center gap-1.5 rounded-xl border border-alora-danger-on-dark/50 bg-alora-danger/30 px-3 py-1 text-xs font-semibold text-white"
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-alora-danger-on-dark" />
              <span>Selisih Hitungan Potong</span>
            </span>
          ))}
      </div>
    </section>
  );
};
