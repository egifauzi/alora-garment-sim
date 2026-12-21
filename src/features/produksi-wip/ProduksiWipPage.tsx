import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleDot, PackageCheck, Scissors, ShieldCheck, Shirt } from 'lucide-react';
import {
  getRemainingButtoningQuota,
  getRemainingSewingQuota,
  getUninspectedAssignmentPcs,
} from '../../domain/quotaGuards';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { computePerMotifReadyForSteamPcs } from '../../domain/spkRollAndQuarantineMetrics';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import { persistSubTab, resolvePersistedSubTab } from '../../utils/navigationPersistence';
import {
  AloraSubTabBar,
  type AloraSubTabItem,
  AtelierMicroLottie,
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

const FLOOR_SUBTABS: readonly FloorSubTab[] = ['cutting', 'sewing_button', 'final_qc', 'steam_fg'];
const VALID_FLOOR_SUBTABS = new Set<FloorSubTab>(FLOOR_SUBTABS);

export const ProduksiWipPage: React.FC<ProduksiWipPageProps> = ({ initialSubTab }) => {
  const {
    currentUser, spks, spkMotifs, models, workers, fabricMotifs, fabricRolls,
    remnantPermakStocks, wasteLogs, sewingAssignments, buttoningAssignments,
    qcInProcessLogs, qcInspections, pieceRateLedger, steamEntries, fgBatches, fgUnits,
    rejectRecords, customerReturns, navIntent, clearNavIntent, flagDefectiveRollAtCutting,
    submitGelarBatchInspection, saveSpkCuttingBreakdown, logRemnantPermakManual,
    logWasteMajun, markWasteSold, upsertWorker, assignSewingWork, transferSewingWork,
    assignButtoningWork, recordQcInProcessLog, recordQcInspection,
    resolveCustomerReturnQc, recordSteamHandover, updateRejectDisposition, afterServerConfirm,
  } = useAloraStore();

  const canWriteFloor = hasRoleCapability(currentUser, 'admin_produksi');
  const canPrintFloorQr = canWriteFloor || hasRoleCapability(currentUser, 'owner');
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('produksi_cutting_jahit', currentUser), [currentUser]);
  const [subTab, setSubTab] = useState<FloorSubTab>(() => {
    if (initialSubTab && VALID_FLOOR_SUBTABS.has(initialSubTab)) return initialSubTab;
    if (navIntent?.tab === 'produksi_cutting_jahit') {
      if (navIntent.focusSection === 'buttoning') return 'sewing_button';
      if (navIntent.subTab && VALID_FLOOR_SUBTABS.has(navIntent.subTab as FloorSubTab)) return navIntent.subTab as FloorSubTab;
    }
    return resolvePersistedSubTab('produksi_cutting_jahit', currentUser?.id, FLOOR_SUBTABS, 'cutting');
  });
  const [selectedWorkflowSpkId, setSelectedWorkflowSpkId] = useState<string>('');
  const [selectedWorkflowSpkMotifId, setSelectedWorkflowSpkMotifId] = useState<string>('');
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
    if (currentUser?.id) persistSubTab('produksi_cutting_jahit', currentUser.id, subTab);
  }, [currentUser?.id, subTab]);

  const handleSelectWorkflowSpkId = useCallback(
    (spkId: string) => {
      setSelectedWorkflowSpkId(spkId);
      const currentBelongsToSpk = spkMotifs.some((m) => m.id === selectedWorkflowSpkMotifId && m.spkId === spkId);
      if (!currentBelongsToSpk) {
        const firstMotif = spkMotifs.find((m) => m.spkId === spkId);
        if (firstMotif) setSelectedWorkflowSpkMotifId(firstMotif.id);
      }
    },
    [spkMotifs, selectedWorkflowSpkMotifId]
  );

  const handleSelectWorkflowMotif = useCallback(
    (spkMotifId: string) => {
      setSelectedWorkflowSpkMotifId(spkMotifId);
      const sm = spkMotifs.find((m) => m.id === spkMotifId);
      if (sm) setSelectedWorkflowSpkId(sm.spkId);
    },
    [spkMotifs]
  );

  const handleProceedToSteam = useCallback(
    (spkMotifId: string) => {
      handleSelectWorkflowMotif(spkMotifId);
      setSubTab('steam_fg');
      setFeedback(null);
      triggerSmartJump();
    },
    [handleSelectWorkflowMotif, triggerSmartJump]
  );

  useEffect(() => {
    if (navIntent?.tab !== 'produksi_cutting_jahit') return;
    if (navIntent.spkId) {
      setSelectedWorkflowSpkId(navIntent.spkId);
      const matchedMotif = spkMotifs.find((m) => m.spkId === navIntent.spkId);
      if (matchedMotif) setSelectedWorkflowSpkMotifId(matchedMotif.id);
    }
    if (navIntent.focusSection === 'buttoning') {
      setSubTab('sewing_button');
      setFocusButtoningSeq((seq) => seq + 1);
    } else if (navIntent.subTab && VALID_FLOOR_SUBTABS.has(navIntent.subTab as FloorSubTab)) {
      setSubTab(navIntent.subTab as FloorSubTab);
      if (navIntent.focusSection === 'smart_subtab' || navIntent.spkId) triggerSmartJump();
    } else if (navIntent.spkId) {
      triggerSmartJump();
    }
    clearNavIntent();
  }, [navIntent, spkMotifs, clearNavIntent, triggerSmartJump]);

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
    const readyForButtoningPcs = spkMotifs.reduce((sum, sm) => {
      const spk = spks.find((s) => s.id === sm.spkId);
      if (!spk || spk.status === 'cancelled' || spk.status === 'completed' || spk.titikKancing <= 0) {
        return sum;
      }
      return (
        sum +
        getRemainingButtoningQuota({
          spkMotifId: sm.id,
          sewingAssignments,
          buttoningAssignments,
          qcInspections,
          pieceRateLedger,
        })
      );
    }, 0);
    const pendingQcPcs = sewingAssignments.reduce(
      (sum, sa) => sum + getUninspectedAssignmentPcs(sa, qcInspections),
      0
    );
    const readyForSteamPcs = computePerMotifReadyForSteamPcs(
      spkMotifs,
      qcInspections,
      steamEntries
    );
    const pendingScanFgPcs =
      fgBatches
        .filter((b) => b.trackingMode === 'batch' && b.status === 'pending_scan_in')
        .reduce((sum, b) => sum + b.initialPcs, 0) +
      fgUnits.filter((u) => u.status === 'pending_scan_in').length;
    const openQuarantineRejects = rejectRecords.filter(
      (r) => r.dispositionStatus === 'di_karantina'
    ).length;

    return {
      rollsAtCutting,
      unallocatedSewingPcs,
      readyForButtoningPcs,
      pendingQcPcs,
      readyForSteamPcs,
      pendingScanFgPcs,
      openQuarantineRejects,
    };
  }, [fabricRolls, spks, spkMotifs, sewingAssignments, buttoningAssignments, qcInspections, pieceRateLedger, steamEntries, fgBatches, fgUnits, rejectRecords]);

  const steamOrderedMotifs = useMemo(() => {
    if (!selectedWorkflowSpkMotifId) return spkMotifs;
    const target = spkMotifs.find((m) => m.id === selectedWorkflowSpkMotifId);
    if (!target) return spkMotifs;
    return [target, ...spkMotifs.filter((m) => m.id !== selectedWorkflowSpkMotifId)];
  }, [spkMotifs, selectedWorkflowSpkMotifId]);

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
      badge: renderCountBadge(floorMetrics.pendingQcPcs, subTab === 'final_qc'),
      icon: <ShieldCheck className="h-4 w-4" />,
    },
    {
      id: 'steam_fg',
      label: 'Label FG & Reject',
      badge: renderCountBadge(floorMetrics.readyForSteamPcs + floorMetrics.openQuarantineRejects, subTab === 'steam_fg'),
      icon: <PackageCheck className="h-4 w-4" />,
    },
  ];

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-surface flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-4 shadow-2xs sm:px-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-alora-gold/35 bg-alora-navy text-alora-gold-light shadow-2xs">
            <AtelierMicroLottie kind="tailor_needle" size={30} triggerOn="hover_and_click" tone="on_dark" />
          </span>
          <div>
            <span className="alora-type-overline">{headerMeta.overline}</span>
            <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
            <p className="alora-type-caption mt-1">{headerMeta.subtitle}</p>
          </div>
        </div>
      </div>

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-6 lg:gap-4">
        <MetricCard label="Meja Gelar" value={`${floorMetrics.rollsAtCutting} Roll`} sublabel="Siap potong" accent="navy" icon={<Scissors className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('cutting')}
        />
        <MetricCard label="Sisa Kuota Bagi" value={formatQty(floorMetrics.unallocatedSewingPcs, 'Pcs')} sublabel="Belum dibagi jahit" accent="neutral" icon={<Shirt className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('sewing_button')}
        />
        <MetricCard label="Belum Diperiksa QC" value={formatQty(floorMetrics.pendingQcPcs, 'Pcs')} sublabel="WIP penjahit / kancing" accent="gold" icon={<ShieldCheck className="h-4 w-4" />} className="lg:col-span-2" onClick={() => jumpToFloorSubTab('final_qc')}
        />
        <MetricCard label="Label & Transit FG" value={formatQty(floorMetrics.readyForSteamPcs + floorMetrics.pendingScanFgPcs, 'Pcs')} sublabel="Siap cetak label / scan masuk" accent="emerald" icon={<PackageCheck className="h-4 w-4" />} className="lg:col-span-3" onClick={() => jumpToFloorSubTab('steam_fg')}
        />
        <MetricCard label="Antrean Kancing" value={formatQty(floorMetrics.readyForButtoningPcs, 'Pcs')} sublabel="Siap proses kancing" accent={floorMetrics.readyForButtoningPcs > 0 ? 'gold' : 'neutral'} icon={<CircleDot className="h-4 w-4" />} className="col-span-2 lg:col-span-3" onClick={() => { setSubTab('sewing_button'); setFocusButtoningSeq((seq) => seq + 1); }}
        />
      </div>

      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={tabItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu Produksi dan QC" />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div key={subTab} ref={subTabRevealRef} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor">
        {subTab === 'cutting' && (
          <TabMejaGelarCutting
            canWrite={canWriteFloor} currentUser={currentUser} spks={spks} spkMotifs={spkMotifs}
            models={models} fabricMotifs={fabricMotifs} fabricRolls={fabricRolls}
            remnantPermakStocks={remnantPermakStocks} wasteLogs={wasteLogs} sewingAssignments={sewingAssignments}
            selectedSpkIdExternal={selectedWorkflowSpkId} onSelectSpkId={handleSelectWorkflowSpkId}
            onFlagDefectiveRoll={flagDefectiveRollAtCutting} onSubmitGelarBatchInspection={submitGelarBatchInspection}
            onSaveCuttingBreakdown={saveSpkCuttingBreakdown} onLogPermakManual={logRemnantPermakManual}
            onLogWasteMajun={logWasteMajun} onMarkWasteSold={markWasteSold}
            onFeedback={setFeedback} afterServerConfirm={afterServerConfirm}
          />
        )}

        {subTab === 'sewing_button' && (
          <TabBagiGarapanKancing
            canWrite={canWriteFloor} spks={spks} spkMotifs={spkMotifs} models={models}
            fabricMotifs={fabricMotifs} workers={workers} sewingAssignments={sewingAssignments}
            buttoningAssignments={buttoningAssignments} qcInProcessLogs={qcInProcessLogs}
            qcInspections={qcInspections} pieceRateLedger={pieceRateLedger}
            selectedSpkMotifId={selectedWorkflowSpkMotifId} onSelectSpkMotifId={handleSelectWorkflowMotif}
            onOpenWorkerModal={() => setWorkerModalOpen(true)} onAssignSewing={assignSewingWork}
            onTransferSewing={transferSewingWork} onAssignButtoning={assignButtoningWork}
            onRecordQcInProcessLog={recordQcInProcessLog} onFeedback={setFeedback} afterServerConfirm={afterServerConfirm}
          />
        )}

        {subTab === 'final_qc' && (
          <TabFinalQcSortir
            canWrite={canWriteFloor} canPrintQr={canPrintFloorQr} spks={spks} spkMotifs={spkMotifs}
            models={models} fabricMotifs={fabricMotifs} workers={workers}
            sewingAssignments={sewingAssignments} buttoningAssignments={buttoningAssignments}
            qcInProcessLogs={qcInProcessLogs} qcInspections={qcInspections} pieceRateLedger={pieceRateLedger}
            remnantPermakStocks={remnantPermakStocks} customerReturns={customerReturns} fgBatches={fgBatches} fgUnits={fgUnits}
            selectedSpkMotifId={selectedWorkflowSpkMotifId} onSelectSpkMotifId={handleSelectWorkflowMotif}
            onProceedToSteam={handleProceedToSteam} onProceedToLabelTab={handleProceedToSteam}
            onRecordQcInspection={recordQcInspection}
            onResolveCustomerReturnQc={resolveCustomerReturnQc} onPrintThermalLabels={setThermalLabelItems}
            onFeedback={setFeedback} afterServerConfirm={afterServerConfirm}
          />
        )}

        {subTab === 'steam_fg' && (
          <TabSteamSerahTerima
            key={selectedWorkflowSpkMotifId || 'steam-default'}
            canWrite={canWriteFloor} canPrintQr={canPrintFloorQr} spks={spks} spkMotifs={steamOrderedMotifs}
            models={models} fabricMotifs={fabricMotifs} qcInspections={qcInspections}
            steamEntries={steamEntries} fgBatches={fgBatches} fgUnits={fgUnits}
            rejectRecords={rejectRecords} workers={workers} sewingAssignments={sewingAssignments}
            onRecordSteamHandover={recordSteamHandover} onUpdateRejectDisposition={updateRejectDisposition}
            onPrintThermalLabels={setThermalLabelItems}
            onFeedback={setFeedback} afterServerConfirm={afterServerConfirm}
          />
        )}
      </div>

      <MasterPekerjaModal
        open={workerModalOpen} canWrite={canWriteFloor} workers={workers}
        onUpsertWorker={upsertWorker} onFeedback={setFeedback}
        onClose={() => setWorkerModalOpen(false)} afterServerConfirm={afterServerConfirm}
      />

      {canPrintFloorQr && (
        <ThermalLabelModal
          open={Boolean(thermalLabelItems)}
          heading="Cetak Label QR Barang Jadi"
          items={thermalLabelItems ?? []}
          onClose={() => setThermalLabelItems(null)}
        />
      )}
    </div>
  );
};

export default ProduksiWipPage;
