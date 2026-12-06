import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, Boxes, Coins, Layers, Lock, Scale, SlidersHorizontal } from 'lucide-react';
import { FeedbackBanner, MetricCard } from '../../components/shared';
import { getReconciledAssetDisplayBuckets } from '../../domain/valuationEngine';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult } from '../../types';
import { canViewFinancials, formatRp } from '../../utils/formatters';
import { ModelTariffAndSpkHppTab } from './ModelTariffAndSpkHppTab';
import { PeriodAnalyticsTab } from './PeriodAnalyticsTab';
import { ZeroDriftAssetTab } from './ZeroDriftAssetTab';

type ValuationSubTab = 'rekonsiliasi_aset' | 'hpp_tarif' | 'analitik_periode';

const VALID_VALUATION_SUBTABS = new Set<ValuationSubTab>([
  'rekonsiliasi_aset',
  'hpp_tarif',
  'analitik_periode',
]);

export const LaporanValuasiPage: React.FC = () => {
  const {
    currentUser,
    navIntent,
    clearNavIntent,
    models,
    fabricTypes,
    fabricMotifs,
    fabricRolls,
    suratJalanReturs,
    spks,
    spkMotifs,
    outboundLogs,
    inventoryItems,
    wasteLogs,
    valuationReport,
    getValuationByPeriod,
    settleRollFinancePrice,
    correctConfirmedRollPrice,
    upsertMasterModel,
    navigateToTab,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<ValuationSubTab>('rekonsiliasi_aset');
  const [scrollPendingSeq, setScrollPendingSeq] = useState(0);
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);

  useEffect(() => {
    if (navIntent?.tab !== 'laporan_valuasi') return;
    if (
      navIntent.subTab &&
      VALID_VALUATION_SUBTABS.has(navIntent.subTab as ValuationSubTab)
    ) {
      setSubTab(navIntent.subTab as ValuationSubTab);
    }
    if (navIntent.focusSection === 'pending_roll_price') {
      setSubTab('rekonsiliasi_aset');
      setScrollPendingSeq((prev) => prev + 1);
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent]);

  useEffect(() => {
    if (scrollPendingSeq === 0 || subTab !== 'rekonsiliasi_aset') return;
    const rafId = window.requestAnimationFrame(() => {
      document
        .getElementById('alora-pending-roll-price')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [scrollPendingSeq, subTab]);

  const displayBuckets = useMemo(
    () => getReconciledAssetDisplayBuckets(valuationReport),
    [valuationReport]
  );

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

  const tabs: Array<{
    id: ValuationSubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'rekonsiliasi_aset', label: 'Valuasi Persediaan', icon: Scale },
    { id: 'hpp_tarif', label: 'HPP SPK & Tarif Model', icon: SlidersHorizontal },
    { id: 'analitik_periode', label: 'Tren & Produk Terlaris', icon: BarChart3 },
  ];

  const isBalanced = Math.abs(valuationReport.conservationDriftExactRp) < 0.01;
  const materialAndAccRp =
    displayBuckets.fabricAssetRp +
    displayBuckets.quarantineClaimRp +
    displayBuckets.accAssetRp;
  const wipAndFgRp = displayBuckets.wipAssetRp + displayBuckets.fgAssetRp;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-alora-border bg-white p-4 shadow-2xs sm:p-5">
        <span className="alora-type-overline">Keuangan &amp; HPP Produksi</span>
        <h1 className="alora-type-heading mt-0.5">
          Laporan Valuasi Aset, HPP SPK &amp; Analitik Margin
        </h1>
        <p className="alora-type-caption mt-1">
          Rekonsiliasi nilai persediaan tanpa selisih, konfirmasi faktur kain, tarif model, serta tren produk terlaris.
        </p>
      </div>

      {/* Top-Level Financial KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="Total Aset Pabrik"
          value={formatRp(displayBuckets.totalFactoryAssetRp, currentUser)}
          sublabel="Persediaan aktif & klaim supplier"
          accent="navy"
          icon={<Coins className="h-4 w-4" />}
        />
        <MetricCard
          label="Kain & Bahan Pembantu"
          value={formatRp(materialAndAccRp, currentUser)}
          sublabel="Kain rak, klaim & aksesoris"
          accent="neutral"
          icon={<Layers className="h-4 w-4" />}
        />
        <MetricCard
          label="WIP & Barang Jadi"
          value={formatRp(wipAndFgRp, currentUser)}
          sublabel="Lantai produksi & siap jual"
          accent="gold"
          icon={<Boxes className="h-4 w-4" />}
        />
        <MetricCard
          label="HPP Pesanan Terkirim"
          value={formatRp(displayBuckets.shippedCogsRp, currentUser)}
          sublabel={isBalanced ? 'Rekonsiliasi: Selisih Rp 0' : 'Periksa selisih buku besar'}
          accent={isBalanced ? 'emerald' : 'danger'}
          icon={<Scale className="h-4 w-4" />}
        />
      </div>

      <div className="alora-subtab-track no-scrollbar" role="tablist" aria-label="Sub-menu Laporan Valuasi">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active ? 'true' : 'false'}
              onClick={() => setSubTab(t.id)}
              className="alora-subtab-btn"
            >
              <Icon
                className={`h-3.5 w-3.5 ${
                  active ? 'text-alora-navy' : 'text-alora-passive'
                }`}
              />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div key={subTab} className="alora-surface-enter">
        {subTab === 'rekonsiliasi_aset' && (
          <ZeroDriftAssetTab
            report={valuationReport}
            fabricRolls={fabricRolls}
            fabricMotifs={fabricMotifs}
            fabricTypes={fabricTypes}
            suratJalanReturs={suratJalanReturs}
            inventoryItems={inventoryItems}
            wasteLogs={wasteLogs}
            currentUser={currentUser}
            onSettleRollPrice={settleRollFinancePrice}
            onCorrectRollPrice={correctConfirmedRollPrice}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'hpp_tarif' && (
          <ModelTariffAndSpkHppTab
            models={models}
            fabricMotifs={fabricMotifs}
            spks={spks}
            report={valuationReport}
            currentUser={currentUser}
            onUpsertModel={upsertMasterModel}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'analitik_periode' && (
          <PeriodAnalyticsTab
            outboundLogs={outboundLogs}
            spks={spks}
            spkMotifs={spkMotifs}
            models={models}
            fabricMotifs={fabricMotifs}
            currentUser={currentUser}
            getValuationByPeriod={getValuationByPeriod}
          />
        )}
      </div>
    </div>
  );
};

export default LaporanValuasiPage;
