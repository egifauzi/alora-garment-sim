import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Scissors } from 'lucide-react';
import type {
  ActionResult, FabricMotif, FabricRoll, GarmentSize, ProductionSpk,
  RemnantPermakStock, SewingAssignment, SizeCutBreakdown, SpkMotifItem,
} from '../../types';
import { ConfirmDialog, EmptyState } from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  buildCuttingConfirmDetails, buildInitialCuttingDrafts, buildInitialCuttingSizeModes,
  clearOppositeModeSizes, computeCuttingMatrixWarnings, formatSavedCuttingSummary,
  getCuttingMatrixLockNote, getMotifNetUsedYards, hasOppositeModeCuttingQty, isCuttingDraftDirty,
  isCuttingMatrixLockedSpk, isCuttingMotifRowLocked, patchCuttingDraftPermak,
  patchCuttingDraftSize, resolveInitialCuttingSizeMode, sumCutSizes,
  type CuttingSizeMode, type MotifMatrixDraft,
} from './cuttingMatrixHelpers';
import { CuttingMatrixDesktopTable } from './CuttingMatrixDesktopTable';
import { CuttingMatrixMobileCard, type CuttingMatrixMobileRow } from './CuttingMatrixMobileCard';
import { formatCuttingSizeModeLabel } from './CuttingSizeModeSwitch';

export interface CuttingMatrixCardProps {
  canWrite: boolean;
  activeSpk?: ProductionSpk;
  motifsInSpk: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  remnantPermakStocks: RemnantPermakStock[];
  sewingAssignments?: readonly SewingAssignment[];
  onSaveCuttingBreakdown: (params: {
    spkMotifId: string;
    sizeCutBreakdown: SizeCutBreakdown;
    permakMetersAdded?: number;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
}

export const CuttingMatrixCard: React.FC<CuttingMatrixCardProps> = ({
  canWrite, activeSpk, motifsInSpk, fabricMotifs, fabricRolls,
  remnantPermakStocks, sewingAssignments = [], onSaveCuttingBreakdown, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const [drafts, setDrafts] = useState<Record<string, MotifMatrixDraft>>(() => buildInitialCuttingDrafts(motifsInSpk));
  const [sizeModes, setSizeModes] = useState<Record<string, CuttingSizeMode>>(() => buildInitialCuttingSizeModes(motifsInSpk));
  const [editingMotifIds, setEditingMotifIds] = useState<Set<string>>(() => new Set());
  const [pendingConfirmMotif, setPendingConfirmMotif] = useState<SpkMotifItem | null>(null);
  const [pendingModeSwitch, setPendingModeSwitch] = useState<{ sm: SpkMotifItem; nextMode: CuttingSizeMode } | null>(null);
  const dirtyMotifIdsRef = useRef<Set<string>>(new Set());
  const editingMotifIdsRef = useRef<Set<string>>(editingMotifIds);
  editingMotifIdsRef.current = editingMotifIds;
  const prevSpkIdRef = useRef<string | undefined>(activeSpk?.id);
  const pendingConfirmMotifRef = useRef<SpkMotifItem | null>(pendingConfirmMotif);
  pendingConfirmMotifRef.current = pendingConfirmMotif;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;
  const confirmInFlightRef = useRef(false);

  const isSpkLocked = isCuttingMatrixLockedSpk(activeSpk);
  const lockedMotifIds = useMemo(
    () => new Set(motifsInSpk.filter((sm) => isCuttingMotifRowLocked(activeSpk, sm.motifId, fabricRolls)).map((sm) => sm.id)),
    [motifsInSpk, activeSpk, fabricRolls],
  );
  const assignedPcsByMotif = useMemo(() => {
    const map = new Map<string, number>();
    for (const sa of sewingAssignments) {
      const net = Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs);
      if (net > 0) map.set(sa.spkMotifId, (map.get(sa.spkMotifId) ?? 0) + net);
    }
    return map;
  }, [sewingAssignments]);
  const hasAnyLockedRow = isSpkLocked || lockedMotifIds.size > 0;
  const hasEditableMotif = motifsInSpk.some((sm) => !lockedMotifIds.has(sm.id));
  const lockNote = getCuttingMatrixLockNote(activeSpk, hasEditableMotif);

  useEffect(() => {
    if (prevSpkIdRef.current !== activeSpk?.id) {
      prevSpkIdRef.current = activeSpk?.id;
      dirtyMotifIdsRef.current.clear();
      setEditingMotifIds(new Set());
      setPendingModeSwitch(null);
      setDrafts(buildInitialCuttingDrafts(motifsInSpk));
      setSizeModes(buildInitialCuttingSizeModes(motifsInSpk));
      return;
    }
    setDrafts((prev) => {
      const next: Record<string, MotifMatrixDraft> = {};
      for (const sm of motifsInSpk) {
        const existing = prev[sm.id];
        const preserve = Boolean(existing) && (
          dirtyMotifIdsRef.current.has(sm.id) || editingMotifIdsRef.current.has(sm.id) ||
          pendingConfirmMotifRef.current?.id === sm.id || isSubmittingRef.current
        );
        next[sm.id] = preserve ? existing : { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
      }
      return next;
    });
    setSizeModes((prev) => {
      const next: Record<string, CuttingSizeMode> = {};
      for (const sm of motifsInSpk) {
        const existing = prev[sm.id];
        const preserve = existing !== undefined && (
          dirtyMotifIdsRef.current.has(sm.id) || editingMotifIdsRef.current.has(sm.id) ||
          pendingConfirmMotifRef.current?.id === sm.id || isSubmittingRef.current ||
          sumCutSizes(sm.sizeCutBreakdown) === 0
        );
        next[sm.id] = preserve ? existing : resolveInitialCuttingSizeMode(sm.sizeCutBreakdown);
      }
      return next;
    });
  }, [activeSpk?.id, motifsInSpk]);

  useEffect(() => {
    confirmInFlightRef.current = false;
  }, [pendingConfirmMotif]);

  useEffect(() => {
    if (pendingConfirmMotif && lockedMotifIds.has(pendingConfirmMotif.id)) {
      pendingConfirmMotifRef.current = null;
      setPendingConfirmMotif(null);
    }
  }, [lockedMotifIds, pendingConfirmMotif]);

  const isMotifSavedLocked = (spkMotifId: string): boolean => {
    const sm = motifsInSpk.find((m) => m.id === spkMotifId);
    return Boolean(sm && sumCutSizes(sm.sizeCutBreakdown) > 0 && !editingMotifIdsRef.current.has(spkMotifId));
  };

  const handleStartEdit = (sm: SpkMotifItem) => {
    if (!canWrite || lockedMotifIds.has(sm.id) || isSubmitting) return;
    setEditingMotifIds((prev) => { const next = new Set(prev); next.add(sm.id); return next; });
  };

  const handleCancelEdit = (sm: SpkMotifItem) => {
    if (isSubmitting) return;
    dirtyMotifIdsRef.current.delete(sm.id);
    setEditingMotifIds((prev) => { const next = new Set(prev); next.delete(sm.id); return next; });
    setDrafts((prev) => ({ ...prev, [sm.id]: { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 } }));
    setSizeModes((prev) => ({ ...prev, [sm.id]: resolveInitialCuttingSizeMode(sm.sizeCutBreakdown) }));
  };

  const applyModeSwitch = (sm: SpkMotifItem, nextMode: CuttingSizeMode) => {
    dirtyMotifIdsRef.current.add(sm.id);
    setSizeModes((prev) => ({ ...prev, [sm.id]: nextMode }));
    setDrafts((prev) => {
      const cur = prev[sm.id] ?? { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
      return { ...prev, [sm.id]: { ...cur, sizes: clearOppositeModeSizes(cur.sizes, nextMode) } };
    });
  };

  const handleRequestModeChange = (sm: SpkMotifItem, nextMode: CuttingSizeMode) => {
    if (!canWrite || lockedMotifIds.has(sm.id) || isMotifSavedLocked(sm.id) || isSubmitting) return;
    const assigned = assignedPcsByMotif.get(sm.id) ?? 0;
    if (assigned > 0) {
      onFeedback({
        ok: false,
        text: `Mode ukuran motif tidak dapat diubah karena sudah ada ${assigned} Pcs garapan jahit aktif. Kosongkan atau sesuaikan garapan jahit terlebih dahulu.`,
      });
      return;
    }
    const draft = drafts[sm.id] ?? { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
    if (hasOppositeModeCuttingQty(draft.sizes, sm.sizeCutBreakdown, nextMode)) {
      setPendingModeSwitch({ sm, nextMode });
      return;
    }
    applyModeSwitch(sm, nextMode);
  };

  const updateSizeQty = (spkMotifId: string, size: GarmentSize, val: number) => {
    if (!canWrite || lockedMotifIds.has(spkMotifId) || isMotifSavedLocked(spkMotifId)) return;
    dirtyMotifIdsRef.current.add(spkMotifId);
    setDrafts((prev) => patchCuttingDraftSize(prev, spkMotifId, size, val));
  };

  const updatePermakMeters = (spkMotifId: string, val: number) => {
    if (!canWrite || lockedMotifIds.has(spkMotifId) || isMotifSavedLocked(spkMotifId)) return;
    dirtyMotifIdsRef.current.add(spkMotifId);
    setDrafts((prev) => patchCuttingDraftPermak(prev, spkMotifId, val));
  };

  const handleOpenSaveConfirm = (sm: SpkMotifItem) => {
    if (!canWrite || lockedMotifIds.has(sm.id) || isMotifSavedLocked(sm.id) || isSubmittingRef.current || confirmInFlightRef.current) return;
    const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
    if (!isCuttingDraftDirty(draft, sm)) return;
    confirmInFlightRef.current = false;
    pendingConfirmMotifRef.current = sm;
    clearSubmitError();
    setPendingConfirmMotif(sm);
  };

  const handleConfirmSaveCutting = () => {
    if (
      !pendingConfirmMotif || pendingConfirmMotifRef.current?.id !== pendingConfirmMotif.id ||
      lockedMotifIds.has(pendingConfirmMotif.id) || confirmInFlightRef.current || isSubmittingRef.current
    ) return;
    const targetMotifId = pendingConfirmMotif.id;
    const draft = drafts[targetMotifId];
    const latestSm = motifsInSpk.find((m) => m.id === targetMotifId);
    if (!draft || !latestSm || !isCuttingDraftDirty(draft, latestSm)) {
      dirtyMotifIdsRef.current.delete(targetMotifId);
      setEditingMotifIds((prev) => { if (!prev.has(targetMotifId)) return prev; const next = new Set(prev); next.delete(targetMotifId); return next; });
      clearSubmitError();
      pendingConfirmMotifRef.current = null;
      setPendingConfirmMotif(null);
      return;
    }
    const mode = sizeModes[targetMotifId] ?? resolveInitialCuttingSizeMode(draft.sizes);
    const cleanedSizes = clearOppositeModeSizes(draft.sizes, mode);
    confirmInFlightRef.current = true;
    const started = runConfirmedMutation({
      mutate: () =>
        onSaveCuttingBreakdown({
          spkMotifId: targetMotifId,
          sizeCutBreakdown: cleanedSizes,
          permakMetersAdded: draft.permakMetersAdded > 0 ? draft.permakMetersAdded : undefined,
        }),
      onConfirmed: (res) => {
        dirtyMotifIdsRef.current.delete(targetMotifId);
        setEditingMotifIds((prev) => { if (!prev.has(targetMotifId)) return prev; const next = new Set(prev); next.delete(targetMotifId); return next; });
        setDrafts((prev) => ({ ...prev, [targetMotifId]: { sizes: cleanedSizes, permakMetersAdded: 0 } }));
        pendingConfirmMotifRef.current = null;
        setPendingConfirmMotif(null);
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => {
        confirmInFlightRef.current = false;
        onFeedback({ ok: false, text: msg });
      },
    });
    if (!started) confirmInFlightRef.current = false;
  };

  const cuttingWarnings = useMemo(
    () => computeCuttingMatrixWarnings({ pendingConfirmMotif, drafts, fabricRolls, activeSpk, remnantPermakStocks }),
    [pendingConfirmMotif, drafts, fabricRolls, activeSpk, remnantPermakStocks],
  );
  const confirmDetails = useMemo(
    () => buildCuttingConfirmDetails({ pendingConfirmMotif, drafts, fabricMotifs, remnantPermakStocks }),
    [pendingConfirmMotif, drafts, fabricMotifs, remnantPermakStocks],
  );

  const rows = useMemo<CuttingMatrixMobileRow[]>(
    () =>
      motifsInSpk.map((sm) => {
        const mtf = fabricMotifs.find((m) => m.id === sm.motifId);
        const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
        const currentPermak = remnantPermakStocks.find((r) => r.motifId === sm.motifId)?.balanceMeters ?? 0;
        const totalCutPcs = sumCutSizes(sm.sizeCutBreakdown);
        const rowLocked = lockedMotifIds.has(sm.id);
        const hasSaved = totalCutPcs > 0;
        const isEditingSaved = canWrite && !rowLocked && hasSaved && editingMotifIds.has(sm.id);
        const isSavedLocked = canWrite && !rowLocked && hasSaved && !editingMotifIds.has(sm.id);
        const sizeMode = canWrite ? (sizeModes[sm.id] ?? resolveInitialCuttingSizeMode(sm.sizeCutBreakdown)) : resolveInitialCuttingSizeMode(sm.sizeCutBreakdown);
        const netUsedYards = getMotifNetUsedYards(fabricRolls, activeSpk?.id, sm.motifId);
        return {
          sm, mtf, draft, sizeMode, assignedPcs: assignedPcsByMotif.get(sm.id) ?? 0,
          totalDraftPcs: sumCutSizes(draft.sizes), totalCutPcs, netUsedYards,
          savedSummary: formatSavedCuttingSummary(sm.sizeCutBreakdown), currentPermak,
          rowLocked, isSavedLocked, isEditingSaved, isDirty: isCuttingDraftDirty(draft, sm),
        };
      }),
    [motifsInSpk, fabricMotifs, fabricRolls, activeSpk?.id, drafts, sizeModes, remnantPermakStocks, lockedMotifIds, editingMotifIds, assignedPcsByMotif, canWrite],
  );

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-t-2xl border-b border-alora-border bg-alora-linen px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          <Scissors className="mt-0.5 h-4 w-4 shrink-0 text-alora-navy" />
          <div>
            <h2 className="alora-type-subheading">
              Hasil Cutting per Motif &amp; Ukuran {activeSpk ? `(${activeSpk.spkCode})` : ''}
            </h2>
            <p className="mt-0.5 alora-type-caption">
              {canWrite
                ? 'Catat realisasi potong per ukuran beserta wajib input sisa kain layak pakai ke Cadangan Permak (meter) per motif. Kolom ukuran mencatat total hasil potong, sedangkan + Tambah Sisa Permak (m) menambah meter sisa baru.'
                : 'Realisasi potong per ukuran dan motif untuk SPK terpilih.'}
            </p>
          </div>
        </div>
      </div>

      {canWrite && (hasAnyLockedRow || activeSpk?.status === 'ditunda_kain_cacat') && lockNote ? (
        <div role="status" className="flex items-start gap-2 border-b border-alora-warning-border bg-alora-warning-soft px-4 py-2.5 text-xs font-medium text-alora-warning-ink sm:px-5">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-alora-warning" aria-hidden="true" />
          <span>{lockNote}</span>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title={canWrite ? 'Pilih SPK untuk mengisi realisasi potong.' : 'Pilih SPK untuk melihat realisasi potong.'}
            description="Daftar motif kain pada SPK terpilih akan muncul pada matriks ukuran ini."
          />
        </div>
      ) : (
        <>
          <div className={`grid grid-cols-1 gap-3 p-3.5 lg:hidden ${rows.length > 1 ? 'alora-odd-last-full md:grid-cols-2' : ''}`}>
            {rows.map((row) => (
              <CuttingMatrixMobileCard
                key={row.sm.id} row={row} canWrite={canWrite} isSubmitting={isSubmitting}
                inMultiColumnGrid={rows.length > 1}
                onUpdateSizeQty={updateSizeQty} onUpdatePermakMeters={updatePermakMeters}
                onRequestModeChange={handleRequestModeChange}
                onStartEdit={handleStartEdit} onCancelEdit={handleCancelEdit} onSave={handleOpenSaveConfirm}
              />
            ))}
          </div>

          <CuttingMatrixDesktopTable
            rows={rows} canWrite={canWrite} isSubmitting={isSubmitting}
            onUpdateSizeQty={updateSizeQty} onUpdatePermakMeters={updatePermakMeters}
            onRequestModeChange={handleRequestModeChange}
            onStartEdit={handleStartEdit} onCancelEdit={handleCancelEdit} onSave={handleOpenSaveConfirm}
          />
        </>
      )}

      {canWrite && (
        <>
          <ConfirmDialog
            open={Boolean(pendingConfirmMotif) && !lockedMotifIds.has(pendingConfirmMotif?.id ?? '')}
            title="Simpan Realisasi Cutting?"
            description="Kuota bagi garapan penjahit diperbarui sesuai total hasil potong motif."
            details={confirmDetails} warnings={cuttingWarnings}
            isSubmitting={isSubmitting} errorMessage={submitError}
            onConfirm={handleConfirmSaveCutting}
            onCancel={() => { if (isSubmitting) return; confirmInFlightRef.current = false; pendingConfirmMotifRef.current = null; clearSubmitError(); setPendingConfirmMotif(null); }}
          />
          <ConfirmDialog
            open={Boolean(pendingModeSwitch)}
            variant="danger"
            title="Ganti Mode Ukuran Potong?"
            description={
              pendingModeSwitch
                ? `Mengganti mode ke ${formatCuttingSizeModeLabel(pendingModeSwitch.nextMode)} akan mengosongkan (menjadi 0) angka hasil potong pada mode ${formatCuttingSizeModeLabel(pendingModeSwitch.nextMode === 'all_size' ? 'sized' : 'all_size')} untuk motif ini.`
                : ''
            }
            confirmLabel="Ya, Ganti Mode"
            onConfirm={() => {
              if (!pendingModeSwitch) return;
              applyModeSwitch(pendingModeSwitch.sm, pendingModeSwitch.nextMode);
              setPendingModeSwitch(null);
            }}
            onCancel={() => setPendingModeSwitch(null)}
          />
        </>
      )}
    </div>
  );
};
