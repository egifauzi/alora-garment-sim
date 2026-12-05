import React, { useEffect, useMemo, useState } from 'react';
import { Shirt, Users } from 'lucide-react';
import type {
  ActionResult,
  ButtoningAssignment,
  ButtoningMode,
  FabricMotif,
  MasterModel,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  Worker,
  WorkerType,
} from '../../types';
import { getRemainingSewingQuota } from '../../domain/quotaGuards';
import { ConfirmDialog, EntityThumbnail, NumericInput } from '../../components/shared';
import { ButtoningProcessPanel, ButtoningTrackingTable } from './ButtoningProcessPanel';
import { MasterPekerjaModal } from './MasterPekerjaModal';
import { OperGarapanModal } from './OperGarapanModal';
import { SewingAssignmentsCard } from './SewingAssignmentsCard';

export interface TabBagiGarapanKancingProps {
  canWrite: boolean;
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  workers: Worker[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  onUpsertWorker: (params: {
    id?: string;
    workerCode: string;
    fullName: string;
    workerType: WorkerType;
    mandorGroup: string;
    phone: string;
    isActive?: boolean;
  }) => ActionResult<Worker>;
  onAssignSewing: (params: {
    spkMotifId: string;
    workerId: string;
    assignedPcs: number;
    notes?: string;
  }) => ActionResult<SewingAssignment>;
  onTransferSewing: (params: {
    sourceAssignmentId: string;
    targetWorkerId: string;
    transferPcs: number;
    notes?: string;
  }) => ActionResult;
  onAssignButtoning: (params: {
    spkMotifId: string;
    sewingAssignmentId?: string;
    mode: ButtoningMode;
    lubangWorkerId: string;
    pasangWorkerId: string;
    qtyPcs: number;
  }) => ActionResult<ButtoningAssignment>;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const TabBagiGarapanKancing: React.FC<TabBagiGarapanKancingProps> = ({
  canWrite,
  spks,
  spkMotifs,
  models,
  fabricMotifs,
  workers,
  sewingAssignments,
  buttoningAssignments,
  qcInspections,
  onUpsertWorker,
  onAssignSewing,
  onTransferSewing,
  onAssignButtoning,
  onFeedback,
}) => {
  const activeTailors = useMemo(
    () => workers.filter((w) => w.isActive && (w.workerType === 'penjahit_internal' || w.workerType === 'cmt_maklon')),
    [workers]
  );

  const [selectedSpkMotifId, setSelectedSpkMotifId] = useState<string>(spkMotifs[0]?.id ?? '');
  const [sewWorkerId, setSewWorkerId] = useState<string>(activeTailors[0]?.id ?? '');
  const [sewQtyPcs, setSewQtyPcs] = useState<number>(10);
  const [sewNotes, setSewNotes] = useState<string>('');
  const [confirmSewOpen, setConfirmSewOpen] = useState(false);

  const [workerModalOpen, setWorkerModalOpen] = useState(false);
  const [transferSource, setTransferSource] = useState<SewingAssignment | null>(null);

  useEffect(() => {
    if (!spkMotifs.some((m) => m.id === selectedSpkMotifId)) {
      setSelectedSpkMotifId(spkMotifs[0]?.id ?? '');
    }
  }, [spkMotifs, selectedSpkMotifId]);

  useEffect(() => {
    if (!activeTailors.some((w) => w.id === sewWorkerId)) {
      setSewWorkerId(activeTailors[0]?.id ?? '');
    }
  }, [activeTailors, sewWorkerId]);

  useEffect(() => {
    if (transferSource && !sewingAssignments.some((s) => s.id === transferSource.id)) {
      setTransferSource(null);
    }
  }, [sewingAssignments, transferSource]);

  const currentSpkMotif = useMemo(
    () => spkMotifs.find((m) => m.id === selectedSpkMotifId) ?? spkMotifs[0],
    [spkMotifs, selectedSpkMotifId]
  );
  const currentSpk = currentSpkMotif ? spks.find((s) => s.id === currentSpkMotif.spkId) : undefined;
  const currentModel = currentSpk ? models.find((m) => m.id === currentSpk.modelId) : undefined;
  const currentMotif = currentSpkMotif ? fabricMotifs.find((f) => f.id === currentSpkMotif.motifId) : undefined;

  const remainingSewingQuota = useMemo(
    () => (currentSpkMotif ? getRemainingSewingQuota(currentSpkMotif, sewingAssignments) : 0),
    [currentSpkMotif, sewingAssignments]
  );

  const effectiveSewWorkerId = activeTailors.some((w) => w.id === sewWorkerId)
    ? sewWorkerId
    : activeTailors[0]?.id ?? '';

  const handleConfirmSewing = () => {
    setConfirmSewOpen(false);
    if (!currentSpkMotif) return;
    const res = onAssignSewing({
      spkMotifId: currentSpkMotif.id,
      workerId: effectiveSewWorkerId,
      assignedPcs: sewQtyPcs,
      notes: sewNotes.trim() || undefined,
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) setSewNotes('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alora-border bg-white px-4 py-3.5 shadow-2xs sm:px-5">
        <span className="font-display text-sm font-bold text-[#14171A]">
          Distribusi Garapan Penjahit &amp; Kancing
        </span>
        <button
          type="button"
          onClick={() => setWorkerModalOpen(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-alora-border-strong bg-alora-linen px-4 py-2 text-xs font-semibold text-[#14171A] hover:bg-white"
        >
          <Users className="h-4 w-4 text-alora-navy" /> Master Pekerja ({workers.length})
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-alora-border bg-white shadow-2xs lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2">
              <Shirt className="h-4 w-4 text-alora-navy" />
              <h3 className="font-display text-sm font-bold text-[#14171A]">Bagi Garapan Jahit</h3>
            </div>
            {currentSpkMotif && (
              <span
                className={`rounded-full px-3 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                  remainingSewingQuota > 0 ? 'bg-alora-navy text-white' : 'bg-red-50 text-red-700'
                }`}
              >
                Sisa Kuota Bagi: {remainingSewingQuota} / {currentSpkMotif.totalCutPcs} Pcs
              </span>
            )}
          </div>

          {spkMotifs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#334155]">Belum ada SPK / hasil cutting tersedia.</div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!canWrite || !currentSpkMotif) return;
                if (sewQtyPcs <= 0 || sewQtyPcs > remainingSewingQuota) {
                  onFeedback({ ok: false, text: `Melebihi Sisa Kuota Bagi (${remainingSewingQuota} Pcs).` });
                  return;
                }
                setConfirmSewOpen(true);
              }}
              className="space-y-3.5 p-4 sm:p-5"
            >
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">SPK &amp; Motif Kain</label>
                <select
                  value={currentSpkMotif?.id ?? ''}
                  onChange={(e) => setSelectedSpkMotifId(e.target.value)}
                  className="min-h-11 min-w-0 w-full appearance-none rounded-xl border border-alora-border-strong bg-alora-linen py-2 pr-9 pl-3.5 text-xs font-semibold text-[#14171A]"
                >
                  {spkMotifs.map((sm) => {
                    const s = spks.find((x) => x.id === sm.spkId);
                    const m = fabricMotifs.find((x) => x.id === sm.motifId);
                    const rem = getRemainingSewingQuota(sm, sewingAssignments);
                    return (
                      <option key={sm.id} value={sm.id}>
                        {s?.spkCode} — {m?.motifName} ({m?.colorVariant}) [Sisa {rem} Pcs]
                      </option>
                    );
                  })}
                </select>
                {currentSpkMotif ? (
                  <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-alora-border bg-alora-linen/70 px-3 py-2">
                    <EntityThumbnail
                      src={currentModel?.samplePhotoUrl}
                      alt={currentModel?.modelName ?? currentSpk?.spkCode ?? ''}
                      secondarySrc={currentMotif?.photoUrl}
                      secondaryAlt={currentMotif?.motifName}
                      fallbackCode={currentModel?.modelCode ?? currentMotif?.motifCode}
                      size="sm"
                    />
                    <div className="min-w-0 text-xs">
                      <div className="truncate font-bold text-[#14171A]">
                        {currentModel?.modelName ?? currentSpk?.spkCode ?? '-'}
                      </div>
                      <div className="truncate text-[11px] text-[#334155]">
                        {currentSpk?.spkCode} •{' '}
                        {currentMotif
                          ? `${currentMotif.motifName} (${currentMotif.colorVariant})`
                          : currentSpkMotif.motifId}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-7">
                  <label className="mb-1 block text-xs font-semibold text-[#14171A]">Penjahit / CMT</label>
                  <select
                    value={effectiveSewWorkerId}
                    onChange={(e) => setSewWorkerId(e.target.value)}
                    disabled={!canWrite}
                    className="min-h-11 min-w-0 w-full appearance-none rounded-xl border border-alora-border-strong bg-alora-linen py-2 pr-9 pl-3 text-xs font-medium text-[#14171A]"
                  >
                    {activeTailors.length === 0 ? (
                      <option value="">— Belum ada pekerja aktif (klik Master Pekerja) —</option>
                    ) : (
                      activeTailors.map((w) => (
                        <option key={w.id} value={w.id}>{w.workerCode} — {w.fullName} ({w.mandorGroup})</option>
                      ))
                    )}
                  </select>
                </div>
                <div className="sm:col-span-5">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-[#14171A]">Qty (Pcs)</label>
                    {canWrite && remainingSewingQuota > 0 && (
                      <button
                        type="button"
                        onClick={() => setSewQtyPcs(remainingSewingQuota)}
                        className="inline-flex min-h-9 sm:min-h-8 items-center rounded-lg border border-alora-border-strong bg-alora-linen px-3 py-1.5 font-mono text-[11px] font-bold text-alora-navy hover:bg-white"
                      >
                        Maks ({remainingSewingQuota})
                      </button>
                    )}
                  </div>
                  <NumericInput
                    value={sewQtyPcs}
                    onChange={setSewQtyPcs}
                    min={1}
                    max={Math.max(1, remainingSewingQuota)}
                    showStepper
                    disabled={!canWrite || remainingSewingQuota <= 0}
                    ariaLabel="Qty Garapan Jahit (Pcs)"
                    inputClassName="rounded-xl bg-alora-linen font-bold text-[#14171A]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#14171A]">Catatan Ukuran / Seri</label>
                <input
                  type="text"
                  disabled={!canWrite}
                  value={sewNotes}
                  onChange={(e) => setSewNotes(e.target.value)}
                  placeholder="Contoh: Seri S, M, L"
                  className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-alora-linen px-3.5 py-2 text-xs"
                />
              </div>

              {canWrite && (
                <button
                  type="submit"
                  disabled={remainingSewingQuota <= 0 || sewQtyPcs <= 0 || sewQtyPcs > remainingSewingQuota || !effectiveSewWorkerId}
                  className="min-h-11 w-full rounded-xl bg-alora-navy px-4 py-2.5 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Bagikan Garapan Jahit
                </button>
              )}
            </form>
          )}
        </div>

        <ButtoningProcessPanel
          canWrite={canWrite}
          spks={spks}
          spkMotifs={spkMotifs}
          models={models}
          fabricMotifs={fabricMotifs}
          workers={workers}
          sewingAssignments={sewingAssignments}
          buttoningAssignments={buttoningAssignments}
          onAssignButtoning={onAssignButtoning}
          onFeedback={onFeedback}
        />
      </div>

      <SewingAssignmentsCard
        canWrite={canWrite}
        spks={spks}
        spkMotifs={spkMotifs}
        fabricMotifs={fabricMotifs}
        workers={workers}
        sewingAssignments={sewingAssignments}
        qcInspections={qcInspections}
        onOpenTransfer={setTransferSource}
      />

      <ButtoningTrackingTable
        spks={spks}
        spkMotifs={spkMotifs}
        models={models}
        fabricMotifs={fabricMotifs}
        workers={workers}
        buttoningAssignments={buttoningAssignments}
        qcInspections={qcInspections}
      />

      <MasterPekerjaModal
        open={workerModalOpen}
        canWrite={canWrite}
        workers={workers}
        onUpsertWorker={onUpsertWorker}
        onFeedback={onFeedback}
        onClose={() => setWorkerModalOpen(false)}
      />

      <OperGarapanModal
        sourceAssignment={transferSource}
        workers={workers}
        spks={spks}
        spkMotifs={spkMotifs}
        fabricMotifs={fabricMotifs}
        qcInspections={qcInspections}
        onTransferSewing={onTransferSewing}
        onFeedback={onFeedback}
        onClose={() => setTransferSource(null)}
      />

      <ConfirmDialog
        open={confirmSewOpen}
        title="Bagikan Garapan Penjahit?"
        description="Kuota hasil cutting motif dialokasikan ke penjahit terpilih."
        details={[
          { label: 'Penjahit / CMT', value: activeTailors.find((w) => w.id === effectiveSewWorkerId)?.fullName ?? '-' },
          { label: 'Jumlah', value: `${sewQtyPcs} Pcs` },
          { label: 'Sisa Kuota', value: `${Math.max(0, remainingSewingQuota - sewQtyPcs)} Pcs` },
        ]}
        onConfirm={handleConfirmSewing}
        onCancel={() => setConfirmSewOpen(false)}
      />
    </div>
  );
};
