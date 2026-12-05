import React, { useEffect, useState } from 'react';
import { Save, Scissors } from 'lucide-react';
import type {
  ActionResult,
  FabricMotif,
  GarmentSize,
  ProductionSpk,
  RemnantPermakStock,
  SizeCutBreakdown,
  SpkMotifItem,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import { ConfirmDialog, EntityThumbnail } from '../../components/shared';

const SIZES: GarmentSize[] = ['ALL', 'S', 'M', 'L', 'XL'];

interface MotifMatrixDraft {
  sizes: SizeCutBreakdown;
  permakMetersAdded: number;
}

export interface CuttingMatrixCardProps {
  canWrite: boolean;
  activeSpk?: ProductionSpk;
  motifsInSpk: SpkMotifItem[];
  fabricMotifs: FabricMotif[];
  remnantPermakStocks: RemnantPermakStock[];
  onSaveCuttingBreakdown: (params: {
    spkMotifId: string;
    sizeCutBreakdown: SizeCutBreakdown;
    permakMetersAdded?: number;
  }) => ActionResult;
  onFeedback: (fb: { ok: boolean; text: string }) => void;
}

export const CuttingMatrixCard: React.FC<CuttingMatrixCardProps> = ({
  canWrite,
  activeSpk,
  motifsInSpk,
  fabricMotifs,
  remnantPermakStocks,
  onSaveCuttingBreakdown,
  onFeedback,
}) => {
  const [drafts, setDrafts] = useState<Record<string, MotifMatrixDraft>>({});
  const [pendingConfirmMotif, setPendingConfirmMotif] = useState<SpkMotifItem | null>(null);

  useEffect(() => {
    const next: Record<string, MotifMatrixDraft> = {};
    for (const sm of motifsInSpk) {
      next[sm.id] = { sizes: { ...sm.sizeCutBreakdown }, permakMetersAdded: 0 };
    }
    setDrafts(next);
  }, [motifsInSpk]);

  const updateSizeQty = (spkMotifId: string, size: GarmentSize, rawVal: string) => {
    const clean = Math.max(0, Math.floor(Number(rawVal) || 0));
    setDrafts((prev) => {
      const cur = prev[spkMotifId] ?? { sizes: { ALL: 0, S: 0, M: 0, L: 0, XL: 0 }, permakMetersAdded: 0 };
      return { ...prev, [spkMotifId]: { ...cur, sizes: { ...cur.sizes, [size]: clean } } };
    });
  };

  const handleConfirmSaveCutting = () => {
    if (!pendingConfirmMotif) return;
    const draft = drafts[pendingConfirmMotif.id];
    setPendingConfirmMotif(null);
    if (!draft) return;
    const res = onSaveCuttingBreakdown({
      spkMotifId: pendingConfirmMotif.id,
      sizeCutBreakdown: draft.sizes,
      permakMetersAdded: draft.permakMetersAdded > 0 ? draft.permakMetersAdded : undefined,
    });
    onFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setDrafts((prev) => ({ ...prev, [pendingConfirmMotif.id]: { ...draft, permakMetersAdded: 0 } }));
    }
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex items-center gap-2 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-3.5">
        <Scissors className="h-4 w-4 text-alora-navy" />
        <h2 className="font-display text-sm font-bold text-[#14171A]">
          Hasil Cutting per Motif &amp; Ukuran {activeSpk ? `(${activeSpk.spkCode})` : ''}
        </h2>
      </div>

      {motifsInSpk.length === 0 ? (
        <div className="p-6 text-center text-xs text-[#334155]">Pilih SPK untuk mengisi realisasi potong.</div>
      ) : (
        <>
          {/* Mobile Cards (< md) */}
          <div className="divide-y divide-alora-border md:hidden">
            {motifsInSpk.map((sm) => {
              const mtf = fabricMotifs.find((m) => m.id === sm.motifId);
              const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
              const totalDraftPcs = SIZES.reduce((acc, sz) => acc + (draft.sizes[sz] ?? 0), 0);
              const currentPermak = remnantPermakStocks.find((r) => r.motifId === sm.motifId)?.balanceMeters ?? 0;

              return (
                <div key={sm.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <EntityThumbnail
                        src={mtf?.photoUrl}
                        alt={mtf?.motifName ?? sm.motifId}
                        fallbackCode={mtf?.motifCode}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-[#14171A]">
                          {mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}
                        </div>
                        <div className="font-mono text-[11px] text-[#334155]">
                          {mtf?.motifCode} • Permak {formatQty(currentPermak, 'm')}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-full bg-alora-navy px-2.5 py-1 font-mono text-xs font-bold tabular-nums text-white">
                      {totalDraftPcs} Pcs
                    </span>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {SIZES.map((sz) => (
                      <div key={sz} className="rounded-xl border border-alora-border bg-alora-linen p-1.5 text-center">
                        <label className="block font-mono text-[10px] font-bold text-[#334155]">{sz}</label>
                        <input
                          type="number"
                          min={0}
                          disabled={!canWrite}
                          value={draft.sizes[sz] ?? 0}
                          onChange={(e) => updateSizeQty(sm.id, sz, e.target.value)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-alora-border-strong bg-white px-1 text-center font-mono text-xs font-bold tabular-nums text-[#14171A] sm:min-h-9"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#14171A]">+ Sisa Permak (m):</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        disabled={!canWrite}
                        value={draft.permakMetersAdded}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [sm.id]: { ...draft, permakMetersAdded: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="min-h-11 w-24 rounded-xl border border-alora-border-strong bg-alora-linen px-3 py-1.5 text-right font-mono text-xs font-bold tabular-nums sm:min-h-9"
                      />
                    </div>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => setPendingConfirmMotif(sm)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-alora-navy px-4 py-2 text-xs font-semibold text-white"
                      >
                        <Save className="h-3.5 w-3.5" /> Simpan
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-gold/40 bg-alora-navy text-[11px] font-semibold uppercase tracking-wider text-white">
                  <th className="px-4 py-2.5">Motif Kain</th>
                  {SIZES.map((sz) => <th key={sz} className="px-2 py-2.5 text-center font-mono">{sz}</th>)}
                  <th className="px-4 py-2.5 text-right">Total Potong</th>
                  <th className="px-4 py-2.5 text-right">+ Sisa Permak (m)</th>
                  {canWrite && <th className="px-4 py-2.5 text-right">Simpan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {motifsInSpk.map((sm) => {
                  const mtf = fabricMotifs.find((m) => m.id === sm.motifId);
                  const draft = drafts[sm.id] ?? { sizes: sm.sizeCutBreakdown, permakMetersAdded: 0 };
                  const totalDraftPcs = SIZES.reduce((acc, sz) => acc + (draft.sizes[sz] ?? 0), 0);
                  const currentPermak = remnantPermakStocks.find((r) => r.motifId === sm.motifId)?.balanceMeters ?? 0;

                  return (
                    <tr key={sm.id} className="hover:bg-alora-linen/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <EntityThumbnail
                            src={mtf?.photoUrl}
                            alt={mtf?.motifName ?? sm.motifId}
                            fallbackCode={mtf?.motifCode}
                            size="sm"
                          />
                          <div>
                            <div className="font-semibold text-[#14171A]">{mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId}</div>
                            <div className="font-mono text-[11px] tabular-nums text-[#334155]">
                              {mtf?.motifCode} • Target {sm.targetRolls} Roll • Permak {formatQty(currentPermak, 'm')}
                            </div>
                          </div>
                        </div>
                      </td>
                      {SIZES.map((sz) => (
                        <td key={sz} className="px-1.5 py-2.5 text-center">
                          <input
                            type="number"
                            min={0}
                            disabled={!canWrite}
                            value={draft.sizes[sz] ?? 0}
                            onChange={(e) => updateSizeQty(sm.id, sz, e.target.value)}
                            className="min-h-11 w-16 rounded-lg border border-alora-border-strong bg-alora-linen px-2 py-1.5 text-right font-mono text-xs font-bold tabular-nums text-[#14171A] focus:border-alora-navy focus:bg-white focus:outline-none disabled:opacity-50 sm:min-h-9"
                          />
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right font-mono text-sm font-bold tabular-nums text-alora-navy">{totalDraftPcs} Pcs</td>
                      <td className="px-4 py-2.5 text-right">
                        <input
                          type="number"
                          step="0.1"
                          min={0}
                          disabled={!canWrite}
                          value={draft.permakMetersAdded}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [sm.id]: { ...draft, permakMetersAdded: Math.max(0, Number(e.target.value) || 0) },
                            }))
                          }
                          className="min-h-11 w-20 rounded-lg border border-alora-border-strong bg-alora-linen px-2.5 py-1.5 text-right font-mono text-xs font-bold tabular-nums text-[#14171A] sm:min-h-9"
                        />
                      </td>
                      {canWrite && (
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setPendingConfirmMotif(sm)}
                            className="inline-flex items-center gap-1 rounded-xl bg-alora-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-alora-navy-light"
                          >
                            <Save className="h-3.5 w-3.5" /> Simpan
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

      <ConfirmDialog
        open={Boolean(pendingConfirmMotif)}
        title="Simpan Realisasi Cutting?"
        description="Kuota bagi garapan penjahit diperbarui sesuai total hasil potong motif."
        details={
          pendingConfirmMotif
            ? [
                { label: 'Motif Kain', value: fabricMotifs.find((m) => m.id === pendingConfirmMotif.motifId)?.motifName ?? pendingConfirmMotif.motifId },
                {
                  label: 'Total Potong',
                  value: `${SIZES.reduce((s, sz) => s + (drafts[pendingConfirmMotif.id]?.sizes[sz] ?? 0), 0)} Pcs`,
                },
                { label: '+ Sisa Permak', value: `${drafts[pendingConfirmMotif.id]?.permakMetersAdded ?? 0} Meter` },
              ]
            : []
        }
        onConfirm={handleConfirmSaveCutting}
        onCancel={() => setPendingConfirmMotif(null)}
      />
    </div>
  );
};
