import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Scissors } from 'lucide-react';
import type {
  ActionResult, FabricMotif, FabricRoll, GarmentSize, ProductionSpk,
  RemnantPermakStock, SizeCutBreakdown, SpkMotifItem,
} from '../../types';
import { ConfirmDialog, EmptyState } from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  buildCuttingConfirmDetails, buildInitialCuttingDrafts, computeCuttingMatrixWarnings,
  formatSavedCuttingSummary, getCuttingMatrixLockNote, isCuttingDraftDirty,
  isCuttingMatrixLockedSpk, isCuttingMotifRowLocked, patchCuttingDraftPermak,
  patchCuttingDraftSize, resolveVisibleCuttingSizes, shouldAutoShowAllSizeColumn,
  sumCutSizes, type MotifMatrixDraft,
} from './cuttingMatrixHelpers';
import { CuttingMatrixDesktopTable } from './CuttingMatrixDesktopTable';
import { CuttingMatrixMobileCard, type CuttingMatrixMobileRow } from './CuttingMatrixMobileCard';

export interface CuttingMatrixCardProps {
  canWrite: boolean;
  activeSpk?: ProductionSpk;
  motifsInSpk: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  remnantPermakStocks: RemnantPermakStock[];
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
  remnantPermakStocks, onSaveCuttingBreakdown, onFeedback, afterServerConfirm,
}) => {
  const { isSubmitting, submitError, clearSubmitError, runConfirmedMutation } =
    useConfirmedMutation(afterServerConfirm);
  const [drafts, setDrafts] = useState<Record<string, MotifMatrixDraft>>({});
  const [editingMotifIds, setEditingMotifIds] = useState<Set<string>>(() => new Set());
  const [pendingConfirmMotif, setPendingConfirmMotif] = useState<SpkMotifItem | null>(null);
  const [showAllColumnOverride, setShowAllColumnOverride] = useState(false);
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
    () =>
      new Set(
        motifsInSpk
          .filter((sm) => isCuttingMotifRowLocked(activeSpk, sm.motifId, fabricRolls))
          .map((sm) => sm.id)
      ),
    [motifsInSpk, activeSpk, fabricRolls]
  );
  const hasAnyLockedRow = isSpkLocked || lockedMotifIds.size > 0;
  const hasEditableMotif = motifsInSpk.some((sm) => !lockedMotifIds.has(sm.id));
  const lockNote = getCuttingMatrixLockNote(activeSpk, hasEditableMotif);

  useEffect(() => {
    if (prevSpkIdRef.current !== activeSpk?.id) {
      prevSpkIdRef.current = activeSpk?.id;
      dirtyMotifIdsRef.current.clear();
      setEditingMotifIds(new Set());
      setDrafts(buildInitialCuttingDrafts(motifsInSpk));
      return;
    }
    setDrafts((prev) => {
      const next: Record<string, MotifMatrixDraft> = {};
      for (const sm of motifsInSpk) {
        const existing = prev[sm.id];
        const shouldPreserve =
          Boolean(existing) &&
          (dirtyMotifIdsRef.current.has(sm.id) ||
            editingMotifIdsRef.current.has(sm.id) ||
            pendingConfirmMotifRef.current?.id === sm.id ||
            isSubmittingRef.current);
        next[sm.id] = shouldPreserve
          ? existing
          : { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
      }
      return next;
    });
  }, [activeSpk?.id, motifsInSpk]);

  useEffect(() => {
    setShowAllColumnOverride(false);
  }, [activeSpk?.id]);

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
    setEditingMotifIds((prev) => {
      const next = new Set(prev);
      next.add(sm.id);
      return next;
    });
  };

  const handleCancelEdit = (sm: SpkMotifItem) => {
    if (isSubmitting) return;
    dirtyMotifIdsRef.current.delete(sm.id);
    setEditingMotifIds((prev) => {
      const next = new Set(prev);
      next.delete(sm.id);
      return next;
    });
    setDrafts((prev) => ({
      ...prev,
      [sm.id]: { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 },
    }));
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
    if (!canWrite || lockedMotifIds.has(sm.id) || isMotifSavedLocked(sm.id)) return;
    const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
    if (!isCuttingDraftDirty(draft, sm)) return;
    confirmInFlightRef.current = false;
    pendingConfirmMotifRef.current = sm;
    clearSubmitError();
    setPendingConfirmMotif(sm);
  };

  const handleConfirmSaveCutting = () => {
    if (
      !pendingConfirmMotif ||
      pendingConfirmMotifRef.current?.id !== pendingConfirmMotif.id ||
      lockedMotifIds.has(pendingConfirmMotif.id) ||
      confirmInFlightRef.current
    ) {
      return;
    }
    const targetMotifId = pendingConfirmMotif.id;
    const draft = drafts[targetMotifId];
    const latestSm = motifsInSpk.find((m) => m.id === targetMotifId);
    if (!draft || !latestSm || !isCuttingDraftDirty(draft, latestSm)) {
      dirtyMotifIdsRef.current.delete(targetMotifId);
      setEditingMotifIds((prev) => {
        if (!prev.has(targetMotifId)) return prev;
        const next = new Set(prev);
        next.delete(targetMotifId);
        return next;
      });
      clearSubmitError();
      pendingConfirmMotifRef.current = null;
      setPendingConfirmMotif(null);
      return;
    }
    confirmInFlightRef.current = true;
    const started = runConfirmedMutation({
      mutate: () =>
        onSaveCuttingBreakdown({
          spkMotifId: targetMotifId,
          sizeCutBreakdown: draft.sizes,
          permakMetersAdded: draft.permakMetersAdded > 0 ? draft.permakMetersAdded : undefined,
        }),
      onConfirmed: (res) => {
        dirtyMotifIdsRef.current.delete(targetMotifId);
        setEditingMotifIds((prev) => {
          if (!prev.has(targetMotifId)) return prev;
          const next = new Set(prev);
          next.delete(targetMotifId);
          return next;
        });
        setDrafts((prev) => {
          const current = prev[targetMotifId] ?? draft;
          return { ...prev, [targetMotifId]: { ...current, permakMetersAdded: 0 } };
        });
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
    () => computeCuttingMatrixWarnings({ pendingConfirmMotif, drafts, fabricRolls, activeSpk }),
    [pendingConfirmMotif, drafts, fabricRolls, activeSpk]
  );

  const confirmDetails = useMemo(
    () => buildCuttingConfirmDetails({ pendingConfirmMotif, drafts, fabricMotifs }),
    [pendingConfirmMotif, drafts, fabricMotifs]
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
        return {
          sm,
          mtf,
          draft,
          totalDraftPcs: sumCutSizes(draft.sizes),
          totalCutPcs,
          savedSummary: formatSavedCuttingSummary(sm.sizeCutBreakdown),
          currentPermak,
          rowLocked,
          isSavedLocked,
          isEditingSaved,
          isDirty: isCuttingDraftDirty(draft, sm),
        };
      }),
    [motifsInSpk, fabricMotifs, drafts, remnantPermakStocks, lockedMotifIds, editingMotifIds, canWrite]
  );

  const activeBreakdowns = useMemo(
    () => rows.map((row) => (canWrite ? row.draft.sizes : row.sm.sizeCutBreakdown)),
    [rows, canWrite]
  );
  const autoShowAllColumn = useMemo(
    () => shouldAutoShowAllSizeColumn(activeBreakdowns),
    [activeBreakdowns]
  );
  const visibleSizes = useMemo(
    () => resolveVisibleCuttingSizes(activeBreakdowns, showAllColumnOverride),
    [activeBreakdowns, showAllColumnOverride]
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
        {canWrite && rows.length > 0 && !autoShowAllColumn ? (
          <button
            type="button"
            onClick={() => setShowAllColumnOverride((prev) => !prev)}
            className="inline-flex min-h-11 sm:min-h-10 shrink-0 items-center rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
          >
            {showAllColumnOverride ? 'Sembunyikan ALL' : 'Tampilkan ALL'}
          </button>
        ) : null}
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
          <div className={`grid grid-cols-1 gap-3 p-3.5 lg:hidden ${rows.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {rows.map((row) => (
              <CuttingMatrixMobileCard
                key={row.sm.id}
                row={row}
                canWrite={canWrite}
                visibleSizes={visibleSizes}
                isSubmitting={isSubmitting}
                inMultiColumnGrid={rows.length > 1}
                onUpdateSizeQty={updateSizeQty}
                onUpdatePermakMeters={updatePermakMeters}
                onStartEdit={handleStartEdit}
                onCancelEdit={handleCancelEdit}
                onSave={handleOpenSaveConfirm}
              />
            ))}
          </div>

          <CuttingMatrixDesktopTable
            rows={rows}
            canWrite={canWrite}
            visibleSizes={visibleSizes}
            isSubmitting={isSubmitting}
            onUpdateSizeQty={updateSizeQty}
            onUpdatePermakMeters={updatePermakMeters}
            onStartEdit={handleStartEdit}
            onCancelEdit={handleCancelEdit}
            onSave={handleOpenSaveConfirm}
          />
        </>
      )}

      {canWrite && (
        <ConfirmDialog
          open={Boolean(pendingConfirmMotif) && !lockedMotifIds.has(pendingConfirmMotif?.id ?? '')}
          title="Simpan Realisasi Cutting?"
          description="Kuota bagi garapan penjahit diperbarui sesuai total hasil potong motif."
          details={confirmDetails} warnings={cuttingWarnings}
          isSubmitting={isSubmitting} errorMessage={submitError}
          onConfirm={handleConfirmSaveCutting}
          onCancel={() => { if (isSubmitting) return; confirmInFlightRef.current = false; pendingConfirmMotifRef.current = null; clearSubmitError(); setPendingConfirmMotif(null); }}
        />
      )}
    </div>
  );
};
