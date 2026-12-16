import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Save, Scissors } from 'lucide-react';
import type {
  ActionResult, FabricMotif, FabricRoll, GarmentSize, ProductionSpk,
  RemnantPermakStock, SizeCutBreakdown, SpkMotifItem,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import { ConfirmDialog, EmptyState, EntityThumbnail, NumericInput } from '../../components/shared';
import { useConfirmedMutation, type AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import {
  buildCuttingConfirmDetails, buildInitialCuttingDrafts, computeCuttingMatrixWarnings,
  getCuttingMatrixLockNote, isCuttingMatrixLockedSpk, isCuttingMotifRowLocked,
  patchCuttingDraftPermak, patchCuttingDraftSize, resolveVisibleCuttingSizes,
  shouldAutoShowAllSizeColumn, sumCutSizes, type MotifMatrixDraft,
} from './cuttingMatrixHelpers';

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
  const [pendingConfirmMotif, setPendingConfirmMotif] = useState<SpkMotifItem | null>(null);
  const [showAllColumnOverride, setShowAllColumnOverride] = useState(false);
  const dirtyMotifIdsRef = useRef<Set<string>>(new Set());
  const prevSpkIdRef = useRef<string | undefined>(activeSpk?.id);
  const pendingConfirmMotifRef = useRef<SpkMotifItem | null>(pendingConfirmMotif);
  pendingConfirmMotifRef.current = pendingConfirmMotif;
  const isSubmittingRef = useRef(isSubmitting);
  isSubmittingRef.current = isSubmitting;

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
    if (pendingConfirmMotif && lockedMotifIds.has(pendingConfirmMotif.id)) {
      setPendingConfirmMotif(null);
    }
  }, [lockedMotifIds, pendingConfirmMotif]);

  const updateSizeQty = (spkMotifId: string, size: GarmentSize, val: number) => {
    if (!canWrite || lockedMotifIds.has(spkMotifId)) return;
    dirtyMotifIdsRef.current.add(spkMotifId);
    setDrafts((prev) => patchCuttingDraftSize(prev, spkMotifId, size, val));
  };

  const updatePermakMeters = (spkMotifId: string, val: number) => {
    if (!canWrite || lockedMotifIds.has(spkMotifId)) return;
    dirtyMotifIdsRef.current.add(spkMotifId);
    setDrafts((prev) => patchCuttingDraftPermak(prev, spkMotifId, val));
  };

  const handleOpenSaveConfirm = (sm: SpkMotifItem) => {
    if (!canWrite || lockedMotifIds.has(sm.id)) return;
    clearSubmitError();
    setPendingConfirmMotif(sm);
  };

  const handleConfirmSaveCutting = () => {
    if (!pendingConfirmMotif || lockedMotifIds.has(pendingConfirmMotif.id)) return;
    const targetMotifId = pendingConfirmMotif.id;
    const draft = drafts[targetMotifId];
    if (!draft) {
      clearSubmitError();
      setPendingConfirmMotif(null);
      return;
    }
    runConfirmedMutation({
      mutate: () =>
        onSaveCuttingBreakdown({
          spkMotifId: targetMotifId,
          sizeCutBreakdown: draft.sizes,
          permakMetersAdded: draft.permakMetersAdded > 0 ? draft.permakMetersAdded : undefined,
        }),
      onConfirmed: (res) => {
        dirtyMotifIdsRef.current.delete(targetMotifId);
        setDrafts((prev) => {
          const current = prev[targetMotifId] ?? draft;
          return { ...prev, [targetMotifId]: { ...current, permakMetersAdded: 0 } };
        });
        setPendingConfirmMotif(null);
        onFeedback({ ok: true, text: res.message });
      },
      onRejected: (msg) => onFeedback({ ok: false, text: msg }),
    });
  };

  const cuttingWarnings = useMemo(
    () => computeCuttingMatrixWarnings({ pendingConfirmMotif, drafts, fabricRolls, activeSpk }),
    [pendingConfirmMotif, drafts, fabricRolls, activeSpk]
  );

  const confirmDetails = useMemo(
    () => buildCuttingConfirmDetails({ pendingConfirmMotif, drafts, fabricMotifs }),
    [pendingConfirmMotif, drafts, fabricMotifs]
  );

  const rows = useMemo(
    () =>
      motifsInSpk.map((sm) => {
        const mtf = fabricMotifs.find((m) => m.id === sm.motifId);
        const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
        const currentPermak = remnantPermakStocks.find((r) => r.motifId === sm.motifId)?.balanceMeters ?? 0;
        return {
          sm,
          mtf,
          draft,
          totalDraftPcs: sumCutSizes(draft.sizes),
          totalCutPcs: sumCutSizes(sm.sizeCutBreakdown),
          currentPermak,
          rowLocked: lockedMotifIds.has(sm.id),
        };
      }),
    [motifsInSpk, fabricMotifs, drafts, remnantPermakStocks, lockedMotifIds]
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
                ? 'Catat realisasi potong per ukuran beserta wajib input sisa kain layak pakai ke Cadangan Permak (meter) per motif.'
                : 'Realisasi potong per ukuran dan motif untuk SPK terpilih.'}
            </p>
          </div>
        </div>
        {canWrite && rows.length > 0 && !autoShowAllColumn ? (
          <button
            type="button"
            onClick={() => setShowAllColumnOverride((prev) => !prev)}
            className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-alora-border-strong bg-white px-3 py-1.5 text-xs font-semibold text-alora-navy hover:bg-alora-stone"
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
          <div className="divide-y divide-alora-border md:hidden">
            {rows.map(({ sm, mtf, draft, totalDraftPcs, totalCutPcs, currentPermak, rowLocked }) => {
              const rowDisabled = !canWrite || rowLocked;
              return (
              <div key={sm.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <EntityThumbnail src={mtf?.photoUrl} alt={mtf?.motifName ?? sm.motifId} fallbackCode={mtf?.motifCode} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#14171A]">{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}</div>
                      <div className="text-xs tabular-nums text-[#334155]">
                        <span className="font-mono">{mtf?.motifCode}</span> • Permak {formatQty(currentPermak, 'm')}
                      </div>
                    </div>
                  </div>
                  {canWrite ? (
                    <span className="rounded-full bg-alora-navy px-2.5 py-1 text-xs font-bold tabular-nums text-white">{totalDraftPcs} Pcs</span>
                  ) : (
                    <div className="shrink-0 text-right">
                      <div className="text-xs text-[#526071]">Total Potong</div>
                      <div className="text-xs font-bold tabular-nums text-[#14171A]">{totalCutPcs} Pcs</div>
                    </div>
                  )}
                </div>

                {canWrite ? (
                  <>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {visibleSizes.map((sz) => (
                        <div key={sz} className="flex items-center justify-between gap-2.5 rounded-xl border border-alora-border bg-alora-linen px-3 py-2">
                          <label htmlFor={`cut-mobile-${sm.id}-${sz}`} className="w-10 shrink-0 text-xs font-bold text-[#334155]">{sz}</label>
                          <NumericInput
                            id={`cut-mobile-${sm.id}-${sz}`} name={`cutMobile_${sm.id}_${sz}`}
                            value={draft.sizes[sz] ?? 0} onChange={(v) => updateSizeQty(sm.id, sz, v)}
                            min={0} showStepper disabled={rowDisabled}
                            ariaLabel={`Qty potong ukuran ${sz}`} className="flex-1" inputClassName="text-xs font-bold text-[#14171A]"
                          />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex-1 space-y-1">
                        <label htmlFor={`cut-mobile-permak-${sm.id}`} className="block text-xs font-semibold text-[#14171A]">+ Sisa Permak (m)</label>
                        <NumericInput
                          id={`cut-mobile-permak-${sm.id}`} name={`cutMobilePermak_${sm.id}`}
                          value={draft.permakMetersAdded} onChange={(v) => updatePermakMeters(sm.id, v)}
                          allowDecimal step={0.5} min={0} showStepper disabled={rowDisabled}
                          ariaLabel="Sisa Permak (m)" inputClassName="rounded-xl text-xs font-bold text-[#14171A]"
                        />
                      </div>
                      <button
                        type="button" disabled={isSubmitting || rowLocked} onClick={() => handleOpenSaveConfirm(sm)}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55 sm:w-auto"
                      >
                        {rowLocked ? <Lock className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                        {rowLocked ? 'Terkunci' : 'Simpan'}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className={`grid ${visibleSizes.length === 4 ? 'grid-cols-4' : 'grid-cols-5'} divide-x divide-alora-border rounded-xl border border-alora-border bg-alora-linen text-center`}>
                    {visibleSizes.map((sz) => (
                      <div key={sz} className="px-2 py-2">
                        <div className="text-xs font-semibold text-[#334155]">{sz}</div>
                        <div className="mt-0.5 text-xs font-bold tabular-nums text-[#14171A]">{sm.sizeCutBreakdown[sz] ?? 0}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left alora-type-table">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-xs font-semibold tracking-[0.01em] text-white">
                  <th className="px-4 py-2.5">Motif Kain</th>
                  {visibleSizes.map((sz) => <th key={sz} className="px-2 py-2.5 text-center">{sz}</th>)}
                  <th className="px-4 py-2.5 text-right">Total Potong</th>
                  {canWrite && <th className="px-4 py-2.5 text-right">+ Sisa Permak (m)</th>}
                  {canWrite && <th className="px-4 py-2.5 text-right">Simpan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {rows.map(({ sm, mtf, draft, totalDraftPcs, totalCutPcs, currentPermak, rowLocked }) => {
                  const rowDisabled = !canWrite || rowLocked;
                  return (
                  <tr key={sm.id} className="hover:bg-alora-linen">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <EntityThumbnail src={mtf?.photoUrl} alt={mtf?.motifName ?? sm.motifId} fallbackCode={mtf?.motifCode} size="sm" />
                        <div>
                          <div className="font-semibold text-[#14171A]">{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}</div>
                          <div className="text-xs tabular-nums text-[#334155]">
                            <span className="font-mono">{mtf?.motifCode}</span> • Target {sm.targetRolls} Roll • Permak {formatQty(currentPermak, 'm')}
                          </div>
                        </div>
                      </div>
                    </td>
                    {visibleSizes.map((sz) => (
                      <td key={sz} className={canWrite ? 'px-1.5 py-2.5 text-center' : 'px-2 py-2.5 text-center font-semibold tabular-nums text-[#14171A]'}>
                        {canWrite ? (
                          <>
                            <label htmlFor={`cut-desktop-${sm.id}-${sz}`} className="sr-only">Qty potong ukuran {sz}</label>
                            <NumericInput
                              id={`cut-desktop-${sm.id}-${sz}`} name={`cutDesktop_${sm.id}_${sz}`}
                              value={draft.sizes[sz] ?? 0} onChange={(v) => updateSizeQty(sm.id, sz, v)}
                              min={0} align="right" disabled={rowDisabled}
                              ariaLabel={`Qty potong ukuran ${sz}`} className="mx-auto w-16"
                              inputClassName="sm:min-h-9 px-2 py-1.5 text-xs font-bold text-[#14171A]"
                            />
                          </>
                        ) : (
                          sm.sizeCutBreakdown[sz] ?? 0
                        )}
                      </td>
                    ))}
                    <td className={`px-4 py-2.5 text-right text-sm font-bold tabular-nums ${canWrite ? 'text-alora-navy' : 'text-[#14171A]'}`}>
                      {canWrite ? totalDraftPcs : totalCutPcs} Pcs
                    </td>
                    {canWrite && (
                      <td className="px-4 py-2.5 text-right">
                        <label htmlFor={`cut-desktop-permak-${sm.id}`} className="sr-only">Sisa Permak (m)</label>
                        <NumericInput
                          id={`cut-desktop-permak-${sm.id}`} name={`cutDesktopPermak_${sm.id}`}
                          value={draft.permakMetersAdded} onChange={(v) => updatePermakMeters(sm.id, v)}
                          allowDecimal step={0.1} min={0} align="right" disabled={rowDisabled}
                          ariaLabel="Sisa Permak (m)" className="ml-auto w-20"
                          inputClassName="sm:min-h-9 px-2.5 py-1.5 text-xs font-bold text-[#14171A]"
                        />
                      </td>
                    )}
                    {canWrite && (
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button" disabled={isSubmitting || rowLocked} onClick={() => handleOpenSaveConfirm(sm)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light disabled:cursor-not-allowed disabled:opacity-55"
                        >
                          {rowLocked ? <Lock className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                          {rowLocked ? 'Terkunci' : 'Simpan'}
                        </button>
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
          onCancel={() => { if (isSubmitting) return; clearSubmitError(); setPendingConfirmMotif(null); }}
        />
      )}
    </div>
  );
};
