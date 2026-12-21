import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, FilePlus2, Layers, Scissors, Shirt, X } from 'lucide-react';
import type { MasterModel, SpkStatus } from '../../types';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { getModuleRoleHeaderMeta } from '../../domain/roleWorkspaceBlueprint';
import { computeSpkActiveWipPcs, computeSpkTotalRejectPcs } from '../../domain/spkRollAndQuarantineMetrics';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, getEffectiveAllowedTabs, hasRoleCapability } from '../../utils/formatters';
import { persistSubTab, resolvePersistedSubTab } from '../../utils/navigationPersistence';
import { AloraSubTabBar, type AloraSubTabItem, FeedbackBanner, MetricCard } from '../../components/shared';
import { MinStockBannerDrawer } from './MinStockBannerDrawer';
import { ModelCatalogPanel } from './ModelCatalogPanel';
import { PhysicalModelModal } from './PhysicalModelModal';
import { CreateSpkFormCard } from './CreateSpkFormCard';
import { SpkMonitoringTable, type SpkExternalFilterRequest } from './SpkMonitoringTable';

type SpkSubTab = 'daftar_spk' | 'buat_spk' | 'katalog_model';
const VALID_SPK_STATUS_FILTERS = new Set<'all' | SpkStatus>([
  'all', 'planned', 'cutting', 'ditunda_kain_cacat', 'in_progress', 'partial_warehouse', 'completed', 'cancelled',
]);

export interface SpkKoordinatorPageProps {
  initialSubTab?: SpkSubTab;
}

export const SpkKoordinatorPage: React.FC<SpkKoordinatorPageProps> = ({ initialSubTab }) => {
  const {
    currentUser, companySettings, models, fabricTypes, fabricMotifs, fabricRolls,
    spks, spkMotifs, sewingAssignments, buttoningAssignments, qcInProcessLogs,
    qcInspections, steamEntries, fgBatches, outboundLogs, customerReturns,
    pieceRateLedger, remnantPermakTxs, inventoryTransactions, wasteLogs,
    minStockAlerts, datasetEpoch, navIntent, clearNavIntent, navigateToTab,
    upsertMasterModel, createMultiMotifSpk, addMotifToSpk, updateSpkMotifTargetRolls,
    removeMotifFromSpk, dropReturnedSpkMotif, cancelSpk, resumePausedSpk, afterServerConfirm,
  } = useAloraStore();

  const canWriteSpk = hasRoleCapability(currentUser, 'koordinator_produksi');
  const headerMeta = useMemo(() => getModuleRoleHeaderMeta('perencanaan_spk', currentUser), [currentUser]);
  const canOpenFloor = useMemo(
    () => getEffectiveAllowedTabs(currentUser, companySettings.enablePayrollModule).includes('produksi_cutting_jahit'),
    [currentUser, companySettings.enablePayrollModule],
  );

  const allowedSubTabs = useMemo<readonly SpkSubTab[]>(
    () => (canWriteSpk ? ['daftar_spk', 'buat_spk', 'katalog_model'] : ['daftar_spk', 'katalog_model']),
    [canWriteSpk],
  );

  const [subTab, setSubTab] = useState<SpkSubTab>(() => {
    if (initialSubTab !== undefined) return allowedSubTabs.includes(initialSubTab) ? initialSubTab : 'daftar_spk';
    if (navIntent?.tab === 'perencanaan_spk' && navIntent.subTab) {
      return allowedSubTabs.includes(navIntent.subTab as SpkSubTab) ? (navIntent.subTab as SpkSubTab) : 'daftar_spk';
    }
    return resolvePersistedSubTab('perencanaan_spk', currentUser?.id, allowedSubTabs, 'daftar_spk');
  });
  const [externalFilterReq, setExternalFilterReq] = useState<SpkExternalFilterRequest | null>(null);
  const [subTabJumpSeq, setSubTabJumpSeq] = useState(0);
  const subTabNavRef = useRef<HTMLDivElement | null>(null);
  const subTabContentRef = useRef<HTMLDivElement | null>(null);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<MasterModel | null>(null);
  const [newlySavedModelId, setNewlySavedModelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useFormRevealAndFocus({ targetRef: subTabNavRef, revealSeq: subTabJumpSeq, focusFirstField: false, smartStickyHeader: true, arrivalSurfaceRef: subTabContentRef });
  const triggerSmartJump = useCallback(() => setSubTabJumpSeq((s) => s + 1), []);

  useEffect(() => {
    if (!canWriteSpk && subTab === 'buat_spk') setSubTab('daftar_spk');
  }, [canWriteSpk, subTab]);

  useEffect(() => {
    if (currentUser?.id && allowedSubTabs.includes(subTab)) {
      persistSubTab('perencanaan_spk', currentUser.id, subTab);
    }
  }, [currentUser?.id, subTab, allowedSubTabs]);

  useEffect(() => {
    if (navIntent?.tab !== 'perencanaan_spk') return;
    const req = navIntent.subTab as SpkSubTab | undefined;
    const nextTab: SpkSubTab =
      req === 'buat_spk' && canWriteSpk
        ? 'buat_spk'
        : req === 'katalog_model'
          ? 'katalog_model'
          : 'daftar_spk';
    setSubTab(nextTab);
    if (navIntent.spkId || navIntent.statusFilter) {
      const matchedSpk = navIntent.spkId ? spks.find((s) => s.id === navIntent.spkId) : undefined;
      const nextStatus =
        navIntent.statusFilter && VALID_SPK_STATUS_FILTERS.has(navIntent.statusFilter as 'all' | SpkStatus)
          ? (navIntent.statusFilter as 'all' | SpkStatus)
          : navIntent.spkId
            ? 'all'
            : undefined;
      setExternalFilterReq((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        searchQuery: matchedSpk ? matchedSpk.spkCode : undefined,
        statusFilter: nextStatus,
        expandSpkId: matchedSpk?.id,
      }));
    }
    if (
      nextTab === 'buat_spk' ||
      navIntent.focusSection === 'smart_subtab' ||
      Boolean(navIntent.spkId || navIntent.statusFilter)
    ) {
      triggerSmartJump();
    }
    clearNavIntent();
  }, [navIntent, spks, canWriteSpk, clearNavIntent, triggerSmartJump]);

  const summary = useMemo(() => {
    const activeSpks = spks.filter(
      (s) =>
        s.status === 'planned' ||
        s.status === 'cutting' ||
        s.status === 'ditunda_kain_cacat' ||
        s.status === 'in_progress' ||
        s.status === 'partial_warehouse'
    ).length;
    const totalCutPcs = spkMotifs.reduce((s, m) => s + m.totalCutPcs, 0);
    const totalSewnNet = sewingAssignments.reduce(
      (s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs),
      0
    );
    const totalPassedA = qcInspections.reduce((s, q) => s + q.passedGradeAPcs, 0);
    const totalGradeB = qcInspections.reduce((s, q) => s + q.gradeBKainPcs + q.gradeBJahitPcs, 0);
    const totalRejectPcs = spks.reduce((s, spk) => s + computeSpkTotalRejectPcs(spk.id, qcInspections), 0);
    const totalSteamed = steamEntries.reduce((s, st) => s + st.steamedGradeAPcs, 0);
    const wipOnFloor = computeSpkActiveWipPcs(totalCutPcs, totalPassedA, totalGradeB, totalRejectPcs);

    return {
      activeSpks, totalCutPcs, totalSewnNet, wipOnFloor,
      totalPassedA, totalGradeB, totalRejectPcs, totalSteamed,
    };
  }, [spks, spkMotifs, sewingAssignments, qcInspections, steamEntries]);

  const handleSelectSubTab = (nextTab: SpkSubTab) => {
    setSubTab(nextTab);
    setFeedback(null);
  };

  const renderCountBadge = (count: number, active: boolean) => (
    <span
      className={`alora-subtab-badge shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.6875rem] font-bold tabular-nums sm:px-2 ${
        active ? 'bg-alora-navy text-white' : 'bg-[#E2DDD2] text-[#334155]'
      }`}
    >
      {count}
    </span>
  );

  const navItems: ReadonlyArray<AloraSubTabItem<SpkSubTab>> = [
    {
      id: 'daftar_spk',
      label: 'Daftar SPK Aktif',
      badge: renderCountBadge(summary.activeSpks, subTab === 'daftar_spk'),
      icon: <ClipboardList className="h-4 w-4" />,
    },
    ...(canWriteSpk
      ? [{ id: 'buat_spk' as const, label: 'Buat SPK Baru', icon: <FilePlus2 className="h-4 w-4" /> }]
      : []),
    {
      id: 'katalog_model',
      label: 'Katalog Model',
      badge: renderCountBadge(models.length, subTab === 'katalog_model'),
      icon: <Layers className="h-4 w-4" />,
    },
  ];

  const openAddModel = () => {
    setEditingModel(null);
    setModelModalOpen(true);
  };

  const openEditModel = (m: MasterModel) => {
    setEditingModel(m);
    setModelModalOpen(true);
  };

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="alora-tactile-surface flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-alora-border bg-white px-5 py-4 shadow-2xs">
        <div>
          <span className="alora-type-overline">{headerMeta.overline}</span>
          <h1 className="alora-type-heading mt-0.5">{headerMeta.title}</h1>
          <p className="alora-type-caption mt-0.5">{headerMeta.subtitle}</p>
        </div>

        {canWriteSpk && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              aria-expanded={subTab === 'buat_spk'}
              aria-controls="alora-create-spk-panel"
              onClick={() => {
                setFeedback(null);
                if (subTab === 'buat_spk') {
                  setSubTab('daftar_spk');
                } else {
                  setSubTab('buat_spk');
                  triggerSmartJump();
                }
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                subTab === 'buat_spk'
                  ? 'border border-alora-navy bg-alora-linen text-alora-navy hover:bg-white'
                  : 'bg-alora-navy text-white hover:bg-alora-navy-light'
              }`}
            >
              {subTab === 'buat_spk' ? (
                <><X className="h-4 w-4 text-alora-navy" /> Tutup Form SPK</>
              ) : (
                <><FilePlus2 className="h-4 w-4 text-alora-gold-light" /> Buat SPK Baru</>
              )}
            </button>
          </div>
        )}
      </div>

      <MinStockBannerDrawer alerts={minStockAlerts} />

      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:gap-4">
        <MetricCard
          label="SPK Aktif"
          value={`${summary.activeSpks}`}
          sublabel={`Total ${spks.length} SPK`}
          accent="navy"
          icon={<ClipboardList className="h-4 w-4" />}
          onClick={() => { handleSelectSubTab('daftar_spk'); triggerSmartJump(); }}
        />
        <MetricCard
          label="Hasil Cutting"
          value={formatQty(summary.totalCutPcs, 'Pcs')}
          sublabel={`Jahit: ${formatQty(summary.totalSewnNet, 'Pcs')}`}
          accent="neutral"
          icon={<Scissors className="h-4 w-4" />}
          onClick={canOpenFloor ? () => navigateToTab('produksi_cutting_jahit', { subTab: 'cutting', focusSection: 'smart_subtab' }) : undefined}
        />
        <MetricCard
          label="WIP Lantai"
          value={formatQty(summary.wipOnFloor, 'Pcs')}
          sublabel="Sedang proses"
          accent="gold"
          icon={<Shirt className="h-4 w-4" />}
          onClick={canOpenFloor ? () => navigateToTab('produksi_cutting_jahit', { subTab: 'sewing_button', focusSection: 'smart_subtab' }) : undefined}
        />
        <MetricCard
          label="Lolos QC A"
          value={formatQty(summary.totalPassedA, 'Pcs')}
          sublabel={`Uap ${summary.totalSteamed} • Grade B ${summary.totalGradeB}${summary.totalRejectPcs > 0 ? ` • Reject ${summary.totalRejectPcs}` : ''}`}
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
          onClick={canOpenFloor ? () => navigateToTab('produksi_cutting_jahit', { subTab: 'final_qc', focusSection: 'smart_subtab' }) : undefined}
        />
      </div>

      <div ref={subTabNavRef} className="scroll-mt-28 alora-sticky-jump-anchor">
        <AloraSubTabBar items={navItems} activeId={subTab} onSelect={handleSelectSubTab} ariaLabel="Sub-menu SPK & Master Model" />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div ref={subTabContentRef} key={subTab} className="alora-surface-enter scroll-mt-28 alora-sticky-jump-anchor">
        {canWriteSpk && subTab === 'buat_spk' && (
          <div id="alora-create-spk-panel">
            <CreateSpkFormCard
              canWrite={canWriteSpk} models={models} fabricTypes={fabricTypes}
              fabricMotifs={fabricMotifs} fabricRolls={fabricRolls} datasetEpoch={datasetEpoch ?? 0}
              selectedModelIdExternal={newlySavedModelId} onOpenNewModelModal={openAddModel}
              onCreateSpk={createMultiMotifSpk} onFeedback={setFeedback}
              afterServerConfirm={afterServerConfirm} onCreatedSuccess={() => setSubTab('daftar_spk')}
            />
          </div>
        )}

        {subTab === 'daftar_spk' && (
          <SpkMonitoringTable
            spks={spks} spkMotifs={spkMotifs} models={models} fabricMotifs={fabricMotifs}
            fabricRolls={fabricRolls} sewingAssignments={sewingAssignments}
            buttoningAssignments={buttoningAssignments} qcInProcessLogs={qcInProcessLogs}
            qcInspections={qcInspections} steamEntries={steamEntries} fgBatches={fgBatches}
            outboundLogs={outboundLogs} customerReturns={customerReturns}
            pieceRateLedger={pieceRateLedger} remnantPermakTxs={remnantPermakTxs}
            inventoryTransactions={inventoryTransactions} wasteLogs={wasteLogs}
            canWriteSpk={canWriteSpk} externalFilterRequest={externalFilterReq}
            onAddMotifToSpk={addMotifToSpk} onUpdateSpkMotifTargetRolls={updateSpkMotifTargetRolls}
            onRemoveMotifFromSpk={removeMotifFromSpk} onDropReturnedSpkMotif={dropReturnedSpkMotif} onCancelSpk={cancelSpk}
            onResumePausedSpk={resumePausedSpk} onFeedback={setFeedback}
          />
        )}

        {subTab === 'katalog_model' && (
          <ModelCatalogPanel
            canWrite={canWriteSpk} currentUser={currentUser} models={models}
            spks={spks} spkMotifs={spkMotifs} fabricMotifs={fabricMotifs}
            onAddNew={openAddModel} onEditModel={openEditModel}
          />
        )}
      </div>

      {canWriteSpk && (
        <PhysicalModelModal
          open={modelModalOpen} canWrite={canWriteSpk} models={models}
          initialEditModel={editingModel} onUpsertModel={upsertMasterModel}
          onSavedModel={(mdl) => setNewlySavedModelId(mdl.id)}
          afterServerConfirm={afterServerConfirm} onClose={() => setModelModalOpen(false)}
        />
      )}
    </div>
  );
};

export default SpkKoordinatorPage;
