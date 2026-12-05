import React, { useMemo, useState } from 'react';
import { Flame, RotateCcw, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import {
  getRemainingSewingQuota,
  getUninspectedAssignmentPcs,
} from '../../domain/quotaGuards';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import {
  FeedbackBanner,
  MetricCard,
  StatusBadge,
  ThermalLabelModal,
  type ThermalLabelItem,
} from '../../components/shared';
import { MasterPekerjaModal } from './MasterPekerjaModal';
import { TabMejaGelarCutting } from './TabMejaGelarCutting';
import { TabBagiGarapanKancing } from './TabBagiGarapanKancing';
import { TabFinalQcSortir } from './TabFinalQcSortir';
import { TabSteamSerahTerima } from './TabSteamSerahTerima';

type FloorSubTab = 'cutting' | 'sewing_button' | 'final_qc' | 'steam_fg';

export const ProduksiWipPage: React.FC = () => {
  const {
    currentUser,
    spks,
    spkMotifs,
    models,
    workers,
    fabricMotifs,
    fabricRolls,
    remnantPermakStocks,
    wasteLogs,
    sewingAssignments,
    buttoningAssignments,
    qcInspections,
    steamEntries,
    fgBatches,
    fgUnits,
    customerReturns,
    flagDefectiveRollAtCutting,
    saveSpkCuttingBreakdown,
    logRemnantPermakManual,
    logWasteMajun,
    markWasteSold,
    upsertWorker,
    assignSewingWork,
    transferSewingWork,
    assignButtoningWork,
    recordQcInspection,
    resolveCustomerReturnQc,
    recordSteamHandover,
  } = useAloraStore();

  const canWriteFloor = hasRoleCapability(currentUser, 'admin_produksi');
  const [subTab, setSubTab] = useState<FloorSubTab>('cutting');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [thermalLabelItems, setThermalLabelItems] = useState<ThermalLabelItem[] | null>(null);

  const floorMetrics = useMemo(() => {
    const rollsAtCutting = fabricRolls.filter((r) => r.status === 'issued_to_cutting').length;
    const unallocatedSewingPcs = spkMotifs.reduce(
      (sum, sm) => sum + getRemainingSewingQuota(sm, sewingAssignments),
      0
    );
    const pendingQcPcs = sewingAssignments.reduce(
      (sum, sa) => sum + getUninspectedAssignmentPcs(sa, qcInspections),
      0
    );
    const totalPassedA = qcInspections.reduce((s, q) => s + q.passedGradeAPcs, 0);
    const totalSteamed = steamEntries.reduce((s, st) => s + st.steamedGradeAPcs, 0);
    const readyForSteamPcs = Math.max(0, totalPassedA - totalSteamed);
    const pendingReturnQcCount = customerReturns.filter((r) => r.status === 'pending_qc').length;

    return {
      rollsAtCutting,
      unallocatedSewingPcs,
      pendingQcPcs,
      readyForSteamPcs,
      pendingReturnQcCount,
    };
  }, [fabricRolls, spkMotifs, sewingAssignments, qcInspections, steamEntries, customerReturns]);

  const tabItems: Array<{
    id: FloorSubTab;
    label: string;
    badgeCount?: number;
    icon: React.ReactNode;
  }> = [
    {
      id: 'cutting',
      label: 'Meja Gelar & Cutting',
      badgeCount: floorMetrics.rollsAtCutting,
      icon: <Scissors className="h-4 w-4" />,
    },
    {
      id: 'sewing_button',
      label: 'Jahit & Kancing',
      badgeCount: floorMetrics.unallocatedSewingPcs,
      icon: <Shirt className="h-4 w-4" />,
    },
    {
      id: 'final_qc',
      label: 'Final QC',
      badgeCount: floorMetrics.pendingQcPcs + floorMetrics.pendingReturnQcCount,
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      id: 'steam_fg',
      label: 'Uap & Serah Terima',
      badgeCount: floorMetrics.readyForSteamPcs,
      icon: <Flame className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Concise Atelier Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-4 shadow-2xs sm:px-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-lg font-bold text-[#14171A]">
              Produksi &amp; Kontrol Kualitas (QC)
            </h1>
            <StatusBadge
              label={canWriteFloor ? 'Admin Produksi' : 'Mode Baca'}
              tone={canWriteFloor ? 'navy' : 'neutral'}
            />
          </div>
          <p className="mt-0.5 text-xs text-[#334155]">
            Kontrol kuota fisik produksi dari meja gelar hingga serah terima barang jadi
          </p>
        </div>
      </div>

      {/* Physical Floor KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-3 lg:grid-cols-5">
        <MetricCard
          label="Meja Gelar"
          value={`${floorMetrics.rollsAtCutting} Roll`}
          sublabel="Siap potong"
          accent="navy"
          icon={<Scissors className="h-4 w-4" />}
        />
        <MetricCard
          label="Sisa Kuota Bagi"
          value={formatQty(floorMetrics.unallocatedSewingPcs, 'Pcs')}
          sublabel="Belum dibagi jahit"
          accent="slate"
          icon={<Shirt className="h-4 w-4" />}
        />
        <MetricCard
          label="Belum Diperiksa QC"
          value={formatQty(floorMetrics.pendingQcPcs, 'Pcs')}
          sublabel="WIP penjahit / kancing"
          accent="gold"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <MetricCard
          label="Siap Uap"
          value={formatQty(floorMetrics.readyForSteamPcs, 'Pcs')}
          sublabel="Lolos QC Grade A"
          accent="emerald"
          icon={<Flame className="h-4 w-4" />}
        />
        <MetricCard
          label="Retur Pelanggan"
          value={`${floorMetrics.pendingReturnQcCount}`}
          sublabel="Menunggu QC"
          accent={floorMetrics.pendingReturnQcCount > 0 ? 'danger' : 'slate'}
          icon={<RotateCcw className="h-4 w-4" />}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* Scrollable Mobile-First Sub-Tab Switcher */}
      <div className="relative rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="overflow-x-auto no-scrollbar px-2">
          <div className="flex min-w-max items-center gap-1">
            {tabItems.map((tab) => {
              const active = subTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSubTab(tab.id);
                    setFeedback(null);
                  }}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors duration-150 ${
                    active
                      ? 'border-alora-gold text-alora-navy'
                      : 'border-transparent text-[#334155] hover:text-[#14171A]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                        active ? 'bg-alora-navy text-white' : 'bg-alora-linen text-[#14171A]'
                      }`}
                    >
                      {tab.badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-2xl bg-gradient-to-l from-white to-transparent md:hidden"
        />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div key={subTab} className="alora-surface-enter">
        {subTab === 'cutting' && (
          <TabMejaGelarCutting
            canWrite={canWriteFloor}
            currentUser={currentUser}
            spks={spks}
            spkMotifs={spkMotifs}
            models={models}
            fabricMotifs={fabricMotifs}
            fabricRolls={fabricRolls}
            remnantPermakStocks={remnantPermakStocks}
            wasteLogs={wasteLogs}
            onFlagDefectiveRoll={flagDefectiveRollAtCutting}
            onSaveCuttingBreakdown={saveSpkCuttingBreakdown}
            onLogPermakManual={logRemnantPermakManual}
            onLogWasteMajun={logWasteMajun}
            onMarkWasteSold={markWasteSold}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'sewing_button' && (
          <TabBagiGarapanKancing
            canWrite={canWriteFloor}
            spks={spks}
            spkMotifs={spkMotifs}
            models={models}
            fabricMotifs={fabricMotifs}
            workers={workers}
            sewingAssignments={sewingAssignments}
            buttoningAssignments={buttoningAssignments}
            qcInspections={qcInspections}
            onOpenWorkerModal={() => setWorkerModalOpen(true)}
            onAssignSewing={assignSewingWork}
            onTransferSewing={transferSewingWork}
            onAssignButtoning={assignButtoningWork}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'final_qc' && (
          <TabFinalQcSortir
            canWrite={canWriteFloor}
            spks={spks}
            spkMotifs={spkMotifs}
            models={models}
            fabricMotifs={fabricMotifs}
            workers={workers}
            sewingAssignments={sewingAssignments}
            buttoningAssignments={buttoningAssignments}
            qcInspections={qcInspections}
            remnantPermakStocks={remnantPermakStocks}
            customerReturns={customerReturns}
            fgBatches={fgBatches}
            onRecordQcInspection={recordQcInspection}
            onResolveCustomerReturnQc={resolveCustomerReturnQc}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'steam_fg' && (
          <TabSteamSerahTerima
            canWrite={canWriteFloor}
            spks={spks}
            spkMotifs={spkMotifs}
            models={models}
            fabricMotifs={fabricMotifs}
            qcInspections={qcInspections}
            steamEntries={steamEntries}
            fgBatches={fgBatches}
            fgUnits={fgUnits}
            onRecordSteamHandover={recordSteamHandover}
            onPrintThermalLabels={setThermalLabelItems}
            onFeedback={setFeedback}
          />
        )}
      </div>

      <MasterPekerjaModal
        open={workerModalOpen}
        canWrite={canWriteFloor}
        workers={workers}
        onUpsertWorker={upsertWorker}
        onFeedback={setFeedback}
        onClose={() => setWorkerModalOpen(false)}
      />

      <ThermalLabelModal
        open={Boolean(thermalLabelItems)}
        heading="Cetak Stiker QR Barang Jadi (Pasca Uap Dingin)"
        items={thermalLabelItems ?? []}
        onClose={() => setThermalLabelItems(null)}
      />
    </div>
  );
};

export default ProduksiWipPage;
