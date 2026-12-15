import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, RotateCcw, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import {
  getRemainingSewingQuota,
  getUninspectedAssignmentPcs,
} from '../../domain/quotaGuards';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import {
  AloraSubTabBar,
  type AloraSubTabItem,
  FeedbackBanner,
  MetricCard,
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
    afterServerConfirm,
  } = useAloraStore();

  const canWriteFloor = hasRoleCapability(currentUser, 'admin_produksi');
  const canPrintFloorQr = canWriteFloor || hasRoleCapability(currentUser, 'owner');
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('produksi_cutting_jahit', currentUser), [currentUser]);
  const [subTab, setSubTab] = useState<FloorSubTab>(initialSubTab ?? 'cutting');
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const [focusButtoningSeq, setFocusButtoningSeq] = useState(0);
  const [buttoningRevealSeq, setButtoningRevealSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabRevealRef = useRef<HTMLDivElement | null>(null);
  const buttoningTargetRef = useRef<HTMLElement | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [thermalLabelItems, setThermalLabelItems] = useState<ThermalLabelItem[] | null>(null);

  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabRevealRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);
  useFormRevealAndFocus({ targetRef: buttoningTargetRef, revealSeq: buttoningRevealSeq });

  useEffect(() => {
    if (navIntent?.tab !== 'produksi_cutting_jahit') return;
    if (navIntent.focusSection === 'buttoning') {
      setSubTab('sewing_button');
      setFocusButtoningSeq((seq) => seq + 1);
    } else if (navIntent.subTab && VALID_FLOOR_SUBTABS.has(navIntent.subTab as FloorSubTab)) {
      setSubTab(navIntent.subTab as FloorSubTab);
      if (navIntent.focusSection === 'smart_subtab') triggerSmartJump();
    }
    clearNavIntent();
  }, [navIntent, clearNavIntent, triggerSmartJump]);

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

  const handleSelectSubTab = (nextTab: FloorSubTab) => {
    setSubTab(nextTab);
    setFeedback(null);
  };

  const jumpToFloorSubTab = (nextTab: FloorSubTab) => {
    handleSelectSubTab(nextTab);
    triggerSmartJump();
  };

  const renderCountBadge = (count: number, active: boolean) =>
    count > 0 ? (
      <span
        className={`alora-subtab-badge shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums sm:px-2 ${
          active ? 'bg-alora-navy text-white' : 'bg-[#E2DDD2] text-[#334155]'
        }`}
      >
        {count}
      </span>
    ) : undefined;

  const tabItems: ReadonlyArray<AloraSubTabItem<FloorSubTab>> = [
    {
      id: 'cutting',
      label: 'Meja Gelar & Cutting',
      badge: renderCountBadge(floorMetrics.rollsAtCutting, subTab === 'cutting'),
      icon: <Scissors className="h-4 w-4" />,
    },
    {
      id: 'sewing_button',
      label: 'Jahit & Kancing',
      badge: renderCountBadge(floorMetrics.unallocatedSewingPcs, subTab === 'sewing_button'),
      icon: <Shirt className="h-4 w-4" />,
    },
    {
      id: 'final_qc',
      label: 'Final QC',
      badge: renderCountBadge(
        floorMetrics.pendingQcPcs + floorMetrics.pendingReturnQcCount,
        subTab === 'final_qc',
      ),
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      id: 'steam_fg',
      label: 'Uap & Serah Terima',
      badge: renderCountBadge(floorMetrics.readyForSteamPcs, subTab === 'steam_fg'),
      icon: <Flame className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* Concise Atelier Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-4 shadow-2xs sm:px-5">
        <div>
          <span className="alora-type-overline">{headerMeta.overline}</span>
          <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
          <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
        </div>
      </div>

      {/* Physical Floor KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6 lg:gap-4">
        <MetricCard label="Meja Gelar" value={`${floorMetrics.rollsAtCutting} Roll`} sublabel="Siap potong" accent="navy" icon={<Scissors className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('cutting')}
        />
        <MetricCard label="Sisa Kuota Bagi" value={formatQty(floorMetrics.unallocatedSewingPcs, 'Pcs')} sublabel="Belum dibagi jahit" accent="neutral" icon={<Shirt className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('sewing_button')}
        />
        <MetricCard label="Belum Diperiksa QC" value={formatQty(floorMetrics.pendingQcPcs, 'Pcs')} sublabel="WIP penjahit / kancing" accent="gold" icon={<ShieldCheck className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('final_qc')}
        />
        <MetricCard label="Siap Uap" value={formatQty(floorMetrics.readyForSteamPcs, 'Pcs')} sublabel="Lolos QC Grade A" accent="emerald" icon={<Flame className="h-4 w-4" />} className="lg:col-span-3" onClick={() => jumpToFloorSubTab('steam_fg')}
        />
        <MetricCard label="Retur Pelanggan" value={`${floorMetrics.pendingReturnQcCount}`} sublabel="Menunggu QC" accent={floorMetrics.pendingReturnQcCount > 0 ? 'danger' : 'neutral'} icon={<RotateCcw className="h-4 w-4" />} className="col-span-2 lg:col-span-3" onClick={() => jumpToFloorSubTab('final_qc')}
        />
      </div>

      {/* Single-Language Segmented Sub-Tab Switcher */}
      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={tabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Produksi dan QC" />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div key={subTab} ref={subTabRevealRef} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor">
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
            afterServerConfirm={afterServerConfirm}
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
            afterServerConfirm={afterServerConfirm}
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
            afterServerConfirm={afterServerConfirm}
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
            afterServerConfirm={afterServerConfirm}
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
        afterServerConfirm={afterServerConfirm}
      />

      {canPrintFloorQr && (
        <ThermalLabelModal
          open={Boolean(thermalLabelItems)}
          heading={
            thermalLabelItems?.some((i) => i.thermalHandling === 'grade_b_direct' || i.metaRight === 'GRADE B')
              ? 'Cetak Label QR Batch Grade B (Tanpa Uap)'
              : 'Cetak Label QR Barang Jadi (Tempel Setelah Uap Dingin)'
          }
          items={thermalLabelItems ?? []}
          onClose={() => setThermalLabelItems(null)}
        />
      )}
    </div>
  );
};

export default ProduksiWipPage;
