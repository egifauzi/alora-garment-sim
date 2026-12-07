import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, RotateCcw, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import {
  getRemainingSewingQuota,
  getUninspectedAssignmentPcs,
} from '../../domain/quotaGuards';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import {
  FeedbackBanner,
  MetricCard,
  ReadOnlyTag,
  ThermalLabelModal,
  type ThermalLabelItem,
} from '../../components/shared';
import { MasterPekerjaModal } from './MasterPekerjaModal';
import { TabMejaGelarCutting } from './TabMejaGelarCutting';
import { TabBagiGarapanKancing } from './TabBagiGarapanKancing';
import { TabFinalQcSortir } from './TabFinalQcSortir';
import { TabSteamSerahTerima } from './TabSteamSerahTerima';
import { resolveButtoningAnchorElement } from './produksiListHelpers';

export { resolveButtoningAnchorElement } from './produksiListHelpers';

type FloorSubTab = 'cutting' | 'sewing_button' | 'final_qc' | 'steam_fg';

export interface ProduksiWipPageProps {
  initialSubTab?: FloorSubTab;
}

const VALID_FLOOR_SUBTABS = new Set<FloorSubTab>([
  'cutting',
  'sewing_button',
  'final_qc',
  'steam_fg',
]);

export const ProduksiWipPage: React.FC<ProduksiWipPageProps> = ({ initialSubTab }) => {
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
    qcInProcessLogs,
    qcInspections,
    steamEntries,
    fgBatches,
    fgUnits,
    customerReturns,
    navIntent,
    clearNavIntent,
    flagDefectiveRollAtCutting,
    submitGelarBatchInspection,
    saveSpkCuttingBreakdown,
    logRemnantPermakManual,
    logWasteMajun,
    markWasteSold,
    upsertWorker,
    assignSewingWork,
    transferSewingWork,
    assignButtoningWork,
    recordQcInProcessLog,
    recordQcInspection,
    resolveCustomerReturnQc,
    recordSteamHandover,
  } = useAloraStore();

  const canWriteFloor = hasRoleCapability(currentUser, 'admin_produksi');
  const canPrintFloorQr = canWriteFloor || hasRoleCapability(currentUser, 'owner');
  const [subTab, setSubTab] = useState<FloorSubTab>(initialSubTab ?? 'cutting');
  const [subTabRevealSeq, setSubTabRevealSeq] = useState(0);
  const [focusButtoningSeq, setFocusButtoningSeq] = useState(0);
  const [buttoningRevealSeq, setButtoningRevealSeq] = useState(0);
  const subTabRevealRef = useRef<HTMLDivElement | null>(null);
  const buttoningTargetRef = useRef<HTMLElement | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [thermalLabelItems, setThermalLabelItems] = useState<ThermalLabelItem[] | null>(null);

  useFormRevealAndFocus({ targetRef: subTabRevealRef, revealSeq: subTabRevealSeq });
  useFormRevealAndFocus({ targetRef: buttoningTargetRef, revealSeq: buttoningRevealSeq });

  useEffect(() => {
    if (navIntent?.tab !== 'produksi_cutting_jahit') return;
    if (navIntent.focusSection === 'buttoning') {
      setSubTab('sewing_button');
      setFocusButtoningSeq((seq) => seq + 1);
    } else {
      if (navIntent.subTab && VALID_FLOOR_SUBTABS.has(navIntent.subTab as FloorSubTab)) {
        setSubTab(navIntent.subTab as FloorSubTab);
      }
      setSubTabRevealSeq((seq) => seq + 1);
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent]);

  useEffect(() => {
    if (focusButtoningSeq === 0 || subTab !== 'sewing_button') return;
    const timer = window.setTimeout(() => {
      const panel = resolveButtoningAnchorElement(document);
      if (panel) {
        buttoningTargetRef.current = panel;
        setButtoningRevealSeq((seq) => seq + 1);
      }
      setFocusButtoningSeq(0);
    }, 24);
    return () => window.clearTimeout(timer);
  }, [focusButtoningSeq, subTab]);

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
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-4 shadow-2xs sm:px-5">
        <div>
          <span className="alora-type-overline">Lantai Produksi &amp; WIP</span>
          <h1 className="alora-type-heading mt-0.5">
            Produksi &amp; Kontrol Kualitas (QC)
          </h1>
          <p className="alora-type-caption mt-1">
            Kontrol kuota fisik produksi dari meja gelar hingga serah terima barang jadi
          </p>
        </div>
        {!canWriteFloor ? (
          <ReadOnlyTag title="Input khusus Admin Produksi" />
        ) : null}
      </div>

      {/* Physical Floor KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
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
          accent="neutral"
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
          accent={floorMetrics.pendingReturnQcCount > 0 ? 'danger' : 'neutral'}
          icon={<RotateCcw className="h-4 w-4" />}
          className="col-span-2 lg:col-span-1"
        />
      </div>

      {/* Single-Language Segmented Sub-Tab Switcher */}
      <div className="alora-subtab-track no-scrollbar" role="tablist" aria-label="Sub-menu Produksi dan QC">
        {tabItems.map((tab) => {
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              onClick={() => {
                setSubTab(tab.id);
                setFeedback(null);
                setSubTabRevealSeq((seq) => seq + 1);
              }}
              className="alora-subtab-btn"
            >
              {tab.icon}
              <span className="alora-subtab-label">{tab.label}</span>
              {typeof tab.badgeCount === 'number' && tab.badgeCount > 0 && (
                <span
                  className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums ${
                    active ? 'bg-alora-navy text-white' : 'bg-[#E2DDD2] text-[#334155]'
                  }`}
                >
                  {tab.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div key={subTab} ref={subTabRevealRef} className="alora-surface-enter scroll-mt-28">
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
            onSubmitGelarBatchInspection={submitGelarBatchInspection}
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
            qcInProcessLogs={qcInProcessLogs}
            qcInspections={qcInspections}
            onOpenWorkerModal={() => setWorkerModalOpen(true)}
            onAssignSewing={assignSewingWork}
            onTransferSewing={transferSewingWork}
            onAssignButtoning={assignButtoningWork}
            onRecordQcInProcessLog={recordQcInProcessLog}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'final_qc' && (
          <TabFinalQcSortir
            canWrite={canWriteFloor}
            canPrintQr={canPrintFloorQr}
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
            onPrintThermalLabels={setThermalLabelItems}
            onFeedback={setFeedback}
          />
        )}

        {subTab === 'steam_fg' && (
          <TabSteamSerahTerima
            canWrite={canWriteFloor}
            canPrintQr={canPrintFloorQr}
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

      {canPrintFloorQr && (
        <ThermalLabelModal
          open={Boolean(thermalLabelItems)}
          heading={
            thermalLabelItems?.some((i) => i.metaRight === 'GRD-B')
              ? 'Cetak Stiker QR Batch Grade B (50×30mm)'
              : 'Cetak Stiker QR Barang Jadi (Pasca Uap Dingin)'
          }
          items={thermalLabelItems ?? []}
          onClose={() => setThermalLabelItems(null)}
        />
      )}
    </div>
  );
};

export default ProduksiWipPage;
