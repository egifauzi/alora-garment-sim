import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, FilePlus2, Layers, Scissors, Shirt, X } from 'lucide-react';
import type { MasterModel } from '../../types';
import { useFormRevealAndFocus } from '../../hooks/useFormRevealAndFocus';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import { FeedbackBanner, MetricCard, ReadOnlyTag } from '../../components/shared';
import { MinStockBannerDrawer } from './MinStockBannerDrawer';
import { ModelCatalogPanel } from './ModelCatalogPanel';
import { PhysicalModelModal } from './PhysicalModelModal';
import { CreateSpkFormCard } from './CreateSpkFormCard';
import { SpkMonitoringTable } from './SpkMonitoringTable';

type SpkSubTab = 'daftar_spk' | 'buat_spk' | 'katalog_model';

export interface SpkKoordinatorPageProps {
  initialSubTab?: SpkSubTab;
}

export const SpkKoordinatorPage: React.FC<SpkKoordinatorPageProps> = ({ initialSubTab }) => {
  const {
    currentUser,
    models,
    fabricTypes,
    fabricMotifs,
    fabricRolls,
    spks,
    spkMotifs,
    sewingAssignments,
    buttoningAssignments,
    qcInProcessLogs,
    qcInspections,
    steamEntries,
    fgBatches,
    outboundLogs,
    customerReturns,
    pieceRateLedger,
    remnantPermakTxs,
    inventoryTransactions,
    wasteLogs,
    minStockAlerts,
    datasetEpoch,
    navIntent,
    clearNavIntent,
    upsertMasterModel,
    createMultiMotifSpk,
    addMotifToSpk,
    updateSpkMotifTargetRolls,
    removeMotifFromSpk,
    cancelSpk,
    resumePausedSpk,
  } = useAloraStore();

  const canWriteSpk = hasRoleCapability(currentUser, 'koordinator_produksi');

  const [subTab, setSubTab] = useState<SpkSubTab>(() =>
    initialSubTab === 'buat_spk' && !canWriteSpk ? 'daftar_spk' : initialSubTab ?? 'daftar_spk',
  );
  const [createSpkRevealSeq, setCreateSpkRevealSeq] = useState(0);
  const [subTabRevealSeq, setSubTabRevealSeq] = useState(0);
  const createSpkRevealRef = useRef<HTMLDivElement | null>(null);
  const subTabRevealRef = useRef<HTMLDivElement | null>(null);
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<MasterModel | null>(null);
  const [newlySavedModelId, setNewlySavedModelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  useFormRevealAndFocus({ targetRef: createSpkRevealRef, revealSeq: createSpkRevealSeq });
  useFormRevealAndFocus({ targetRef: subTabRevealRef, revealSeq: subTabRevealSeq });

  useEffect(() => {
    if (!canWriteSpk && subTab === 'buat_spk') {
      setSubTab('daftar_spk');
    }
  }, [canWriteSpk, subTab]);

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
    if (nextTab === 'buat_spk') setCreateSpkRevealSeq((s) => s + 1);
    else setSubTabRevealSeq((s) => s + 1);
    clearNavIntent();
  }, [navIntent, canWriteSpk, clearNavIntent]);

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
    const totalGradeB = qcInspections.reduce(
      (s, q) => s + q.gradeBKainPcs + q.gradeBJahitPcs,
      0
    );
    const totalSteamed = steamEntries.reduce((s, st) => s + st.steamedGradeAPcs, 0);
    const wipOnFloor = Math.max(0, totalCutPcs - totalPassedA - totalGradeB);

    return { activeSpks, totalCutPcs, totalSewnNet, wipOnFloor, totalPassedA, totalGradeB, totalSteamed };
  }, [spks, spkMotifs, sewingAssignments, qcInspections, steamEntries]);

  const navItems: Array<{ id: SpkSubTab; label: string; badge?: number; icon: React.ReactNode }> = [
    { id: 'daftar_spk', label: 'Daftar SPK Aktif', badge: summary.activeSpks, icon: <ClipboardList className="h-4 w-4" /> },
    ...(canWriteSpk
      ? [{ id: 'buat_spk' as const, label: 'Buat SPK Baru', icon: <FilePlus2 className="h-4 w-4" /> }]
      : []),
    { id: 'katalog_model', label: 'Katalog Model', badge: models.length, icon: <Layers className="h-4 w-4" /> },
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
    <div className="space-y-5">
      {/* Atelier Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-alora-border bg-white px-5 py-4 shadow-2xs">
        <div>
          <h1 className="alora-type-heading">
            Perencanaan SPK &amp; Model
          </h1>
          <p className="alora-type-caption mt-0.5">
            SPK Cutting multi-motif, katalog model fisik &amp; pantauan kuantitas produksi
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {!canWriteSpk && (
            <ReadOnlyTag title="Input SPK & Model khusus Koordinator Produksi" />
          )}
          {canWriteSpk && (
            <button
              type="button"
              aria-expanded={subTab === 'buat_spk'}
              aria-controls="alora-create-spk-panel"
              onClick={() => {
                setFeedback(null);
                if (subTab === 'buat_spk') {
                  setSubTab('daftar_spk');
                  setSubTabRevealSeq((s) => s + 1);
                } else {
                  setSubTab('buat_spk');
                  setCreateSpkRevealSeq((s) => s + 1);
                }
              }}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                subTab === 'buat_spk'
                  ? 'border border-alora-navy bg-alora-linen text-alora-navy hover:bg-white'
                  : 'bg-alora-navy text-white hover:bg-alora-navy-light'
              }`}
            >
              {subTab === 'buat_spk' ? (
                <>
                  <X className="h-4 w-4 text-alora-navy" /> Tutup Form SPK
                </>
              ) : (
                <>
                  <FilePlus2 className="h-4 w-4 text-alora-gold-light" /> Buat SPK Baru
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {canWriteSpk && subTab === 'buat_spk' && (
        <div
          id="alora-create-spk-panel"
          ref={createSpkRevealRef}
          className="alora-surface-enter scroll-mt-28"
        >
          <CreateSpkFormCard
            canWrite={canWriteSpk}
            models={models}
            fabricTypes={fabricTypes}
            fabricMotifs={fabricMotifs}
            fabricRolls={fabricRolls}
            datasetEpoch={datasetEpoch ?? 0}
            selectedModelIdExternal={newlySavedModelId}
            onOpenNewModelModal={openAddModel}
            onCreateSpk={createMultiMotifSpk}
            onFeedback={setFeedback}
            onCreatedSuccess={() => {
              setSubTab('daftar_spk');
              setSubTabRevealSeq((s) => s + 1);
            }}
          />
        </div>
      )}

      <MinStockBannerDrawer alerts={minStockAlerts} />

      {/* Physical KPI Strip */}
      <div className="alora-stagger grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <MetricCard
          label="SPK Aktif"
          value={`${summary.activeSpks}`}
          sublabel={`Total ${spks.length} SPK`}
          accent="navy"
          icon={<ClipboardList className="h-4 w-4" />}
        />
        <MetricCard
          label="Hasil Cutting"
          value={formatQty(summary.totalCutPcs, 'Pcs')}
          sublabel={`Jahit: ${formatQty(summary.totalSewnNet, 'Pcs')}`}
          accent="neutral"
          icon={<Scissors className="h-4 w-4" />}
        />
        <MetricCard
          label="WIP Lantai"
          value={formatQty(summary.wipOnFloor, 'Pcs')}
          sublabel="Sedang proses"
          accent="gold"
          icon={<Shirt className="h-4 w-4" />}
        />
        <MetricCard
          label="Lolos QC A"
          value={formatQty(summary.totalPassedA, 'Pcs')}
          sublabel={`Uap ${summary.totalSteamed} • Grade B ${summary.totalGradeB}`}
          accent="emerald"
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
      </div>

      {/* Single-Language Segmented Sub-Tab Track */}
      <div className="relative">
        <div role="tablist" aria-label="Sub-menu SPK & Master Model" className="alora-subtab-track no-scrollbar">
          {navItems.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active}
                onClick={() => {
                  setSubTab(item.id);
                  setFeedback(null);
                  if (item.id === 'buat_spk') setCreateSpkRevealSeq((s) => s + 1);
                  else setSubTabRevealSeq((s) => s + 1);
                }}
                className="alora-subtab-btn shrink-0"
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-bold tabular-nums ${
                      active ? 'bg-alora-navy text-white' : 'bg-[#E2DDD2] text-[#334155]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-6 rounded-r-xl bg-gradient-to-l from-alora-linen to-transparent md:hidden"
        />
      </div>

      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      {subTab !== 'buat_spk' && (
        <div key={subTab} ref={subTabRevealRef} className="alora-surface-enter scroll-mt-28">
          {subTab === 'daftar_spk' && (
            <SpkMonitoringTable
              spks={spks}
              spkMotifs={spkMotifs}
              models={models}
              fabricMotifs={fabricMotifs}
              fabricRolls={fabricRolls}
              sewingAssignments={sewingAssignments}
              buttoningAssignments={buttoningAssignments}
              qcInProcessLogs={qcInProcessLogs}
              qcInspections={qcInspections}
              steamEntries={steamEntries}
              fgBatches={fgBatches}
              outboundLogs={outboundLogs}
              customerReturns={customerReturns}
              pieceRateLedger={pieceRateLedger}
              remnantPermakTxs={remnantPermakTxs}
              inventoryTransactions={inventoryTransactions}
              wasteLogs={wasteLogs}
              canWriteSpk={canWriteSpk}
              onAddMotifToSpk={addMotifToSpk}
              onUpdateSpkMotifTargetRolls={updateSpkMotifTargetRolls}
              onRemoveMotifFromSpk={removeMotifFromSpk}
              onCancelSpk={cancelSpk}
              onResumePausedSpk={resumePausedSpk}
              onFeedback={setFeedback}
            />
          )}

          {subTab === 'katalog_model' && (
            <ModelCatalogPanel
              canWrite={canWriteSpk}
              currentUser={currentUser}
              models={models}
              onAddNew={openAddModel}
              onEditModel={openEditModel}
            />
          )}
        </div>
      )}

      {canWriteSpk && (
        <PhysicalModelModal
          open={modelModalOpen}
          canWrite={canWriteSpk}
          models={models}
          initialEditModel={editingModel}
          onUpsertModel={upsertMasterModel}
          onSavedModel={(mdl) => setNewlySavedModelId(mdl.id)}
          onClose={() => setModelModalOpen(false)}
        />
      )}
    </div>
  );
};

export default SpkKoordinatorPage;
