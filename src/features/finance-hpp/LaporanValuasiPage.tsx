import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Boxes, Coins, FileCheck2, Layers, Lock, Scale, SlidersHorizontal } from 'lucide-react';
import { AloraSubTabBar, type AloraSubTabItem, FeedbackBanner, MetricCard } from '../../components/shared';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult } from '../../types';
import { canViewFinancials, formatRp } from '../../utils/formatters';
import { persistSubTab, resolvePersistedSubTab } from '../../utils/navigationPersistence';
import { ModelTariffAndSpkHppTab } from './ModelTariffAndSpkHppTab';
import { PeriodAnalyticsTab } from './PeriodAnalyticsTab';
import { ZeroDriftAssetTab } from './ZeroDriftAssetTab';

type ValuationSubTab = 'rekonsiliasi_aset' | 'hpp_tarif' | 'analitik_periode';
const VALUATION_SUBTABS: readonly ValuationSubTab[] = ['rekonsiliasi_aset', 'hpp_tarif', 'analitik_periode'];

function resolveValuationSubTab(raw?: string): ValuationSubTab | null {
  if (raw === 'rekonsiliasi_aset' || raw === 'valuasi') return 'rekonsiliasi_aset';
  if (raw === 'hpp_tarif') return 'hpp_tarif';
  if (raw === 'analitik_periode' || raw === 'tren_terlaris') return 'analitik_periode';
  return null;
}

export interface LaporanValuasiPageProps { initialSubTab?: ValuationSubTab; }

export const LaporanValuasiPage: React.FC<LaporanValuasiPageProps> = ({ initialSubTab }) => {
  const {
    currentUser, navIntent, clearNavIntent, models, fabricTypes, fabricMotifs, fabricRolls,
    suratJalanReturs, spks, spkMotifs, outboundLogs, inventoryItems, wasteLogs, valuationReport,
    getValuationByPeriod, settleRollFinancePrice, correctConfirmedRollPrice,
    setInventoryItemUnitPrice, upsertMasterModel, navigateToTab,
  } = useAloraStore();

  const hasFinancialAccess = Boolean(currentUser && canViewFinancials(currentUser));
  const [subTab, setSubTab] = useState<ValuationSubTab>(() => {
    if (initialSubTab && VALUATION_SUBTABS.includes(initialSubTab)) return initialSubTab;
    if (navIntent?.tab === 'laporan_valuasi') {
      if (navIntent.focusSection === 'pending_roll_price') return 'rekonsiliasi_aset';
      const resolved = resolveValuationSubTab(navIntent.subTab);
      if (resolved) return resolved;
    }
    return resolvePersistedSubTab('laporan_valuasi', currentUser?.id, VALUATION_SUBTABS, 'rekonsiliasi_aset');
  });
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const [pendingRollRevealSeq, setPendingRollRevealSeq] = useState(0);
  const [pendingAccRevealSeq, setPendingAccRevealSeq] = useState(0);
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabPanelRef = useRef<HTMLDivElement | null>(null);

  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabPanelRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);

  useEffect(() => {
    if (currentUser?.id && hasFinancialAccess) {
      persistSubTab('laporan_valuasi', currentUser.id, subTab);
    }
  }, [currentUser?.id, hasFinancialAccess, subTab]);

  useEffect(() => {
    if (navIntent?.tab !== 'laporan_valuasi') return;
    const nextSubTab = resolveValuationSubTab(navIntent.subTab);
    if (navIntent.focusSection === 'pending_roll_price') {
      setSubTab('rekonsiliasi_aset');
      setPendingRollRevealSeq((prev) => prev + 1);
    } else if (nextSubTab) {
      setSubTab(nextSubTab);
      if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent, triggerSmartJump]);

  const pendingFinanceRolls = useMemo(
    () => fabricRolls.filter((r) => r.priceStatus === 'pending_finance').length, [fabricRolls]
  );
  const pendingAccPriceCount = useMemo(
    () => inventoryItems.filter((i) => i.unitPriceRp <= 0).length, [inventoryItems]
  );
  const totalPendingPriceCount = pendingFinanceRolls + pendingAccPriceCount;
  const displayBuckets = useMemo(() => getReconciledAssetDisplayBuckets(valuationReport), [valuationReport]);

  if (!currentUser || !canViewFinancials(currentUser)) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-alora-danger-border bg-alora-danger-soft text-alora-danger">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="alora-type-subheading">
              Khusus Owner &amp; Admin Finance
            </h2>
            <p className="alora-type-caption mt-1">
              Laporan nilai persediaan, HPP seri produksi, dan margin penjualan hanya terbuka untuk Owner dan Admin Finance.
            </p>
            <button
              type="button"
              onClick={() => navigateToTab('dashboard')}
              className="mt-4 min-h-11 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
            >
              Kembali ke Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSelectSubTab = (nextTab: ValuationSubTab) => {
    setSubTab(nextTab);
  };
  const jumpToReconciliation = () => { setSubTab('rekonsiliasi_aset'); triggerSmartJump(); };

  const tabItems: ReadonlyArray<AloraSubTabItem<ValuationSubTab>> = (
    [
      { id: 'rekonsiliasi_aset', label: 'Valuasi Persediaan', icon: Scale },
      { id: 'hpp_tarif', label: 'HPP SPK & Tarif Model', icon: SlidersHorizontal },
      { id: 'analitik_periode', label: 'Tren & Produk Terlaris', icon: BarChart3 },
    ] as const
  ).map((t) => {
    const Icon = t.icon;
    return { id: t.id, label: t.label, icon: <Icon className={`h-3.5 w-3.5 shrink-0 ${subTab === t.id ? 'text-alora-navy' : 'text-alora-passive'}`} /> };
  });

  const isBalanced = Math.abs(valuationReport.conservationDriftExactRp) < 0.01;
  const materialAndAccRp = displayBuckets.fabricAssetRp + displayBuckets.accAssetRp;
  const wipAndFgRp = displayBuckets.wipAssetRp + displayBuckets.fgAssetRp;

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-surface flex flex-col gap-3 rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <span className="alora-type-overline">Keuangan &amp; HPP Produksi</span>
          <h1 className="alora-type-heading mt-0.5">
            Laporan Valuasi Aset, HPP SPK &amp; Analitik Margin
          </h1>
          <p className="alora-type-caption mt-1">
            Rekonsiliasi nilai persediaan tanpa selisih, konfirmasi faktur kain, tarif model, serta tren produk terlaris.
          </p>
        </div>
        {totalPendingPriceCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setSubTab('rekonsiliasi_aset');
              if (pendingFinanceRolls > 0) setPendingRollRevealSeq((prev) => prev + 1);
              else setPendingAccRevealSeq((prev) => prev + 1);
            }}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <FileCheck2 className="h-4 w-4 text-alora-gold-light" />
            <span className="tabular-nums">
              {pendingAccPriceCount > 0 && pendingFinanceRolls === 0
                ? `Konfirmasi Harga Aksesoris (${pendingAccPriceCount})`
                : pendingAccPriceCount > 0
                ? `Konfirmasi Harga Nota & Part (${totalPendingPriceCount})`
                : `Konfirmasi Harga Nota (${pendingFinanceRolls})`}
            </span>
          </button>
        )}
      </div>

      {/* Top-Level Financial KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="Total Aset Pabrik"
          value={formatRp(displayBuckets.totalFactoryAssetRp, currentUser)}
          sublabel="Persediaan aktif di dalam pabrik"
          accent="navy"
          icon={<Coins className="h-4 w-4" />}
          onClick={jumpToReconciliation}
        />
        <MetricCard
          label="Kain & Bahan Pembantu"
          value={formatRp(materialAndAccRp, currentUser)}
          sublabel="Kain rak & aksesoris gudang"
          accent="neutral"
          icon={<Layers className="h-4 w-4" />}
          onClick={jumpToReconciliation}
        />
        <MetricCard
          label="WIP & Barang Jadi"
          value={formatRp(wipAndFgRp, currentUser)}
          sublabel="Lantai produksi & siap jual"
          accent="gold"
          icon={<Boxes className="h-4 w-4" />}
          onClick={jumpToReconciliation}
        />
        <MetricCard
          label="HPP Pesanan Terkirim"
          value={formatRp(displayBuckets.shippedCogsRp, currentUser)}
          sublabel={isBalanced ? 'Rekonsiliasi: Selisih Rp\u00A00' : 'Periksa selisih buku besar'}
          accent={isBalanced ? 'emerald' : 'danger'}
          icon={<Scale className="h-4 w-4" />}
          onClick={jumpToReconciliation}
        />
      </div>

      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={tabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Laporan Valuasi" />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div ref={subTabPanelRef} key={subTab} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor">
        {subTab === 'rekonsiliasi_aset' && (
          <ZeroDriftAssetTab
            report={valuationReport} fabricRolls={fabricRolls} fabricMotifs={fabricMotifs} fabricTypes={fabricTypes}
            suratJalanReturs={suratJalanReturs} inventoryItems={inventoryItems} wasteLogs={wasteLogs} currentUser={currentUser}
            pendingRollRevealSeq={pendingRollRevealSeq} pendingAccRevealSeq={pendingAccRevealSeq}
            onSettleRollPrice={settleRollFinancePrice} onCorrectRollPrice={correctConfirmedRollPrice}
            onSetInventoryItemPrice={setInventoryItemUnitPrice} onFeedback={setFeedback}
          />
        )}

        {subTab === 'hpp_tarif' && (
          <ModelTariffAndSpkHppTab
            models={models} fabricMotifs={fabricMotifs} spks={spks} spkMotifs={spkMotifs}
            report={valuationReport} currentUser={currentUser} onUpsertModel={upsertMasterModel} onFeedback={setFeedback}
          />
        )}

        {subTab === 'analitik_periode' && (
          <PeriodAnalyticsTab
            outboundLogs={outboundLogs} spks={spks} spkMotifs={spkMotifs} models={models}
            fabricMotifs={fabricMotifs} currentUser={currentUser} getValuationByPeriod={getValuationByPeriod}
          />
        )}
      </div>
    </div>
  );
};

export default LaporanValuasiPage;
