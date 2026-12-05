import React, { useState } from 'react';
import { BarChart3, Lock, Scale, SlidersHorizontal } from 'lucide-react';
import { useAloraStore } from '../../store/useAloraStore';
import type { ActionResult } from '../../types';
import { canViewFinancials } from '../../utils/formatters';
import { ModelTariffAndSpkHppTab } from './ModelTariffAndSpkHppTab';
import { PeriodAnalyticsTab } from './PeriodAnalyticsTab';
import { ZeroDriftAssetTab } from './ZeroDriftAssetTab';

type ValuationSubTab = 'rekonsiliasi_aset' | 'hpp_tarif' | 'analitik_periode';

export const LaporanValuasiPage: React.FC = () => {
  const {
    currentUser,
    models,
    fabricMotifs,
    fabricRolls,
    spks,
    spkMotifs,
    outboundLogs,
    inventoryItems,
    wasteLogs,
    valuationReport,
    getValuationByPeriod,
    settleRollFinancePrice,
    upsertMasterModel,
    navigateToTab,
  } = useAloraStore();

  const [subTab, setSubTab] = useState<ValuationSubTab>('rekonsiliasi_aset');
  const [feedback, setFeedback] = useState<ActionResult<unknown> | null>(null);

  if (!currentUser || !canViewFinancials(currentUser)) {
    return (
      <div className="rounded-2xl border border-alora-border bg-white p-6">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-700">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-[#14171A]">
              Khusus Owner &amp; Admin Finance
            </h2>
            <p className="mt-1 text-xs text-[#334155]">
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

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-alora-border bg-alora-linen shadow-2xs">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto p-1.5 pr-6 md:pr-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'border border-alora-gold/40 bg-alora-navy text-white shadow-2xs'
                    : 'text-[#334155] hover:bg-white hover:text-[#14171A]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${
                    active ? 'text-alora-gold-light' : 'text-[#334155]'
                  }`}
                />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#FAF9F5] to-transparent md:hidden"
        />
      </div>

      {feedback && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="ml-3 inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl px-3 text-xs font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      {subTab === 'rekonsiliasi_aset' && (
        <ZeroDriftAssetTab
          report={valuationReport}
          fabricRolls={fabricRolls}
          fabricMotifs={fabricMotifs}
          inventoryItems={inventoryItems}
          wasteLogs={wasteLogs}
          currentUser={currentUser}
          onSettleRollPrice={settleRollFinancePrice}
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
  );
};

export default LaporanValuasiPage;
