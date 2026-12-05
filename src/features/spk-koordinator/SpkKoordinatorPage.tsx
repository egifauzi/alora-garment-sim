import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, FilePlus2, Layers, Scissors, Shirt, X } from 'lucide-react';
import type { MasterModel } from '../../types';
import { useAloraStore } from '../../store/useAloraStore';
import { formatQty, hasRoleCapability } from '../../utils/formatters';
import { MetricCard, StatusBadge } from '../../components/shared';
import { MinStockBannerDrawer } from './MinStockBannerDrawer';
import { ModelCatalogPanel } from './ModelCatalogPanel';
import { PhysicalModelModal } from './PhysicalModelModal';
import { CreateSpkFormCard } from './CreateSpkFormCard';
import { SpkMonitoringTable } from './SpkMonitoringTable';

type SpkSubTab = 'daftar_spk' | 'buat_spk' | 'katalog_model';

export const SpkKoordinatorPage: React.FC = () => {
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
    qcInspections,
    steamEntries,
    fgBatches,
    minStockAlerts,
    upsertMasterModel,
    createMultiMotifSpk,
  } = useAloraStore();

  const canWriteSpk = hasRoleCapability(currentUser, 'koordinator_produksi');

  const [subTab, setSubTab] = useState<SpkSubTab>('daftar_spk');
  const [modelModalOpen, setModelModalOpen] = useState(false);
  const [editingModel, setEditingModel] = useState<MasterModel | null>(null);
  const [newlySavedModelId, setNewlySavedModelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const summary = useMemo(() => {
    const activeSpks = spks.filter(
      (s) => s.status === 'planned' || s.status === 'cutting' || s.status === 'in_progress'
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-5 py-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-lg font-bold text-[#14171A]">
              Perencanaan SPK &amp; Model
            </h1>
            <StatusBadge
              label={canWriteSpk ? 'Koordinator Produksi' : 'Mode Baca'}
              tone={canWriteSpk ? 'navy' : 'neutral'}
            />
          </div>
          <p className="mt-0.5 text-xs text-[#334155]">
            SPK Cutting multi-motif, katalog model fisik &amp; pantauan kuantitas produksi
          </p>
        </div>

        {canWriteSpk && subTab !== 'buat_spk' && (
          <button
            type="button"
            onClick={() => setSubTab('buat_spk')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
          >
            <FilePlus2 className="h-4 w-4 text-alora-gold-light" /> Buat SPK Baru
          </button>
        )}
      </div>

      <MinStockBannerDrawer alerts={minStockAlerts} />

      {/* Physical KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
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
          accent="slate"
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

      {/* Mobile-First Horizontal Sub-Tab Bar */}
      <div className="relative overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 pr-6 md:pr-1.5">
          {navItems.map((item) => {
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSubTab(item.id);
                  setFeedback(null);
                }}
                className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-b-2 border-b-alora-gold bg-alora-navy text-white'
                    : 'text-[#334155] hover:bg-alora-linen'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-alora-linen text-[#14171A]'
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
          className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-white to-transparent md:hidden"
        />
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium ${
            feedback.ok
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
              : 'border-red-300 bg-red-50 text-red-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {subTab === 'daftar_spk' && (
        <SpkMonitoringTable
          spks={spks}
          spkMotifs={spkMotifs}
          models={models}
          fabricMotifs={fabricMotifs}
          fabricRolls={fabricRolls}
          sewingAssignments={sewingAssignments}
          buttoningAssignments={buttoningAssignments}
          qcInspections={qcInspections}
          steamEntries={steamEntries}
          fgBatches={fgBatches}
        />
      )}

      {subTab === 'buat_spk' && (
        <CreateSpkFormCard
          canWrite={canWriteSpk}
          models={models}
          fabricTypes={fabricTypes}
          fabricMotifs={fabricMotifs}
          fabricRolls={fabricRolls}
          selectedModelIdExternal={newlySavedModelId}
          onOpenNewModelModal={openAddModel}
          onCreateSpk={createMultiMotifSpk}
          onFeedback={setFeedback}
          onCreatedSuccess={() => setSubTab('daftar_spk')}
        />
      )}

      {subTab === 'katalog_model' && (
        <ModelCatalogPanel
          canWrite={canWriteSpk}
          models={models}
          onAddNew={openAddModel}
          onEditModel={openEditModel}
        />
      )}

      <PhysicalModelModal
        open={modelModalOpen}
        canWrite={canWriteSpk}
        models={models}
        initialEditModel={editingModel}
        onUpsertModel={upsertMasterModel}
        onSavedModel={(mdl) => setNewlySavedModelId(mdl.id)}
        onClose={() => setModelModalOpen(false)}
      />
    </div>
  );
};

export default SpkKoordinatorPage;
