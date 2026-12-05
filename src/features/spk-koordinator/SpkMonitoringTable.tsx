import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search } from 'lucide-react';
import type {
  ButtoningAssignment,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  MasterModel,
  ProductionSpk,
  QcInspection,
  SewingAssignment,
  SpkMotifItem,
  SpkStatus,
  SteamEntry,
} from '../../types';
import { formatDateWib, formatQty } from '../../utils/formatters';
import { StatusBadge } from '../../components/shared';
import { buildSpkMonitoringRows } from './spkMetricsHelper';

export interface SpkMonitoringTableProps {
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  models: MasterModel[];
  fabricMotifs: FabricMotif[];
  fabricRolls: FabricRoll[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
}

const STATUS_BADGE_MAP: Record<
  SpkStatus,
  { label: string; tone: 'neutral' | 'navy' | 'gold' | 'success' | 'warning' | 'danger' }
> = {
  planned: { label: 'Rencana', tone: 'neutral' },
  cutting: { label: 'Meja Gelar', tone: 'warning' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

export const SpkMonitoringTable: React.FC<SpkMonitoringTableProps> = (props) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SpkStatus>('all');
  const [expandedSpkIds, setExpandedSpkIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of props.spks) init[s.id] = true;
    return init;
  });

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return buildSpkMonitoringRows(props).filter((entry) => {
      if (statusFilter !== 'all' && entry.spk.status !== statusFilter) return false;
      if (!q) return true;
      return Boolean(
        entry.spk.spkCode.toLowerCase().includes(q) ||
          entry.model?.modelName.toLowerCase().includes(q) ||
          entry.motifs.some(
            (m) => m.motifLabel.toLowerCase().includes(q) || m.motifCode.toLowerCase().includes(q)
          )
      );
    });
  }, [props, searchQuery, statusFilter]);

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-4">
        <div>
          <h2 className="font-display text-sm font-bold text-[#14171A]">Daftar SPK &amp; Progres Lini</h2>
          <p className="text-xs text-[#5A6065]">Klik baris SPK untuk rincian per motif kain</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-[#5A6065]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari SPK, model, motif..."
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-9 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none sm:min-h-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SpkStatus)}
            className="min-h-11 min-w-0 appearance-none rounded-xl border border-alora-border-strong bg-white py-2 pr-9 pl-3 text-xs font-semibold text-[#14171A] sm:min-h-10"
          >
            <option value="all">Semua Status</option>
            <option value="planned">Rencana</option>
            <option value="cutting">Meja Gelar</option>
            <option value="in_progress">Berjalan</option>
            <option value="completed">Selesai</option>
          </select>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#5A6065]">Belum ada SPK yang sesuai filter.</div>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="divide-y divide-alora-border md:hidden">
            {rows.map(({ spk, model, motifs, totals }) => {
              const isOpen = expandedSpkIds[spk.id] ?? true;
              const badge = STATUS_BADGE_MAP[spk.status];
              const pct =
                totals.cutPcs > 0
                  ? Math.min(100, Math.round(((totals.steamedPcs + totals.gradeBTotal) / totals.cutPcs) * 100))
                  : 0;

              return (
                <div key={spk.id} className="p-4 space-y-3">
                  <button
                    type="button"
                    onClick={() => setExpandedSpkIds((prev) => ({ ...prev, [spk.id]: !isOpen }))}
                    className="flex w-full items-start justify-between gap-2 text-left"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-alora-navy">{spk.spkCode}</span>
                        <StatusBadge label={badge.label} tone={badge.tone} />
                        {spk.titikKancing > 0 && (
                          <StatusBadge label={`${spk.titikKancing} Titik`} tone="gold" mono />
                        )}
                      </div>
                      <div className="mt-1 font-semibold text-sm text-[#14171A]">
                        {model ? model.modelName : spk.modelId}
                      </div>
                      <div className="text-[11px] text-[#5A6065]">
                        {motifs.length} Motif • {formatDateWib(spk.createdAt)}
                      </div>
                    </div>
                    <span className="rounded-lg border border-alora-border bg-alora-linen p-1.5 text-[#474D52]">
                      {isOpen ? <ChevronUpIcon /> : <ChevronDown className="h-4 w-4" />}
                    </span>
                  </button>

                  <div className="grid grid-cols-4 gap-2 rounded-xl border border-alora-border bg-alora-linen p-2.5 text-center font-mono text-[11px] tabular-nums">
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Roll</div>
                      <div className="font-bold text-[#14171A]">{totals.rollsScannedOut}/{totals.targetRolls}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Potong</div>
                      <div className="font-bold text-[#14171A]">{totals.cutPcs}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">QC A</div>
                      <div className="font-bold text-emerald-700">{totals.passedGradeA}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#5A6065]">Uap/FG</div>
                      <div className="font-bold text-alora-navy">{totals.steamedPcs} ({pct}%)</div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="space-y-2 pl-2 border-l-2 border-alora-gold/60">
                      {motifs.map((m) => (
                        <div key={m.spkMotif.id} className="rounded-xl border border-alora-border bg-white p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#14171A]">{m.motifLabel}</span>
                            <span className="font-mono text-[11px] text-[#5A6065]">{m.motifCode}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[11px] tabular-nums text-[#474D52]">
                            <span>Potong: <strong>{m.cutPcs}</strong></span>
                            <span>• Jahit: <strong>{m.sewnAssignedNet}</strong></span>
                            {spk.titikKancing > 0 && <span>• Kancing: <strong>{m.buttonedPcs}</strong></span>}
                            <span>• A/Rwk/B: <strong className="text-emerald-700">{m.passedGradeA}</strong>/{m.reworkTotal}/<strong className="text-red-700">{m.gradeBTotal}</strong></span>
                            {m.yardsReturned > 0 && <span className="text-red-700">• Retur {formatQty(m.yardsReturned, 'yd')}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-alora-border bg-alora-linen/60 text-[11px] font-semibold uppercase tracking-wider text-[#5A6065]">
                  <th className="px-4 py-3">SPK / Motif Kain</th>
                  <th className="px-3 py-3 text-right">Roll (Out/Target)</th>
                  <th className="px-3 py-3 text-right">Retur Kain</th>
                  <th className="px-3 py-3 text-right">Cutting</th>
                  <th className="px-3 py-3 text-right">Jahit</th>
                  <th className="px-3 py-3 text-right">Kancing</th>
                  <th className="px-3 py-3 text-right">QC (A / Rwk / B)</th>
                  <th className="px-3 py-3 text-right">Uap &amp; FG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-alora-border">
                {rows.map(({ spk, model, motifs, totals }) => {
                  const isOpen = expandedSpkIds[spk.id] ?? true;
                  const badge = STATUS_BADGE_MAP[spk.status];
                  const pct =
                    totals.cutPcs > 0
                      ? Math.min(100, Math.round(((totals.steamedPcs + totals.gradeBTotal) / totals.cutPcs) * 100))
                      : 0;

                  return (
                    <React.Fragment key={spk.id}>
                      <tr
                        onClick={() => setExpandedSpkIds((prev) => ({ ...prev, [spk.id]: !isOpen }))}
                        className="cursor-pointer bg-alora-linen/70 hover:bg-alora-linen"
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-2">
                            <span className="mt-0.5 text-[#5A6065]">
                              {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold tabular-nums text-alora-navy">{spk.spkCode}</span>
                                <StatusBadge label={badge.label} tone={badge.tone} />
                                {spk.titikKancing > 0 && (
                                  <StatusBadge label={`${spk.titikKancing} Titik`} tone="gold" mono />
                                )}
                              </div>
                              <div className="mt-0.5 font-semibold text-[#14171A]">
                                {model ? `${model.modelCode} — ${model.modelName}` : spk.modelId}
                                <span className="ml-2 font-normal text-[#5A6065]">({motifs.length} motif)</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-[#14171A]">
                          {totals.rollsScannedOut} / {totals.targetRolls} Roll
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {totals.yardsReturned > 0 ? (
                            <span className="font-bold text-red-700">{formatQty(totals.yardsReturned, 'yd')}</span>
                          ) : (
                            <span className="text-[#8C9298]">0 yd</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold tabular-nums text-[#14171A]">{totals.cutPcs} Pcs</td>
                        <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#14171A]">{totals.sewnAssignedNet} Pcs</td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          {spk.titikKancing > 0 ? <span className="font-semibold text-[#14171A]">{totals.buttonedPcs} Pcs</span> : <span className="text-[#8C9298]">—</span>}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums">
                          <span className="font-bold text-emerald-700">{totals.passedGradeA}</span>
                          <span className="text-[#8C9298]"> / </span>
                          <span className="font-semibold text-amber-700">{totals.reworkTotal}</span>
                          <span className="text-[#8C9298]"> / </span>
                          <span className="font-semibold text-red-700">{totals.gradeBTotal}</span>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <div className="font-mono font-bold tabular-nums text-alora-navy">
                            {totals.steamedPcs} Uap • {totals.fgScannedInA + totals.fgScannedInB} FG
                          </div>
                          <div className="mt-1 flex items-center justify-end gap-1.5">
                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-alora-border">
                              <div style={{ width: `${pct}%` }} className="h-full bg-alora-navy" />
                            </div>
                            <span className="font-mono text-[10px] font-semibold tabular-nums text-[#5A6065]">{pct}%</span>
                          </div>
                        </td>
                      </tr>

                      {isOpen &&
                        motifs.map((m) => (
                          <tr key={m.spkMotif.id} className="bg-white hover:bg-alora-stone/60">
                            <td className="py-2.5 pr-3 pl-10">
                              <div className="font-medium text-[#14171A]">{m.motifLabel}</div>
                              <div className="font-mono text-[11px] tabular-nums text-[#5A6065]">
                                {m.motifCode}{m.sizeSummary ? ` • [${m.sizeSummary}]` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                              {m.rollsScannedOut}/{m.targetRolls} <span className="text-[11px] text-[#8C9298]">({formatQty(m.yardsIssuedGross, 'yd')})</span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              {m.yardsReturned > 0 ? <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700">{formatQty(m.yardsReturned, 'yd')}</span> : <span className="text-[#8C9298]">0</span>}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums text-[#14171A]">{m.cutPcs}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#474D52]">{m.sewnAssignedNet}/{m.cutPcs}</td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                              {spk.titikKancing > 0 ? `${m.buttonedPcs} (${m.buttonedPcs * spk.titikKancing} ttk)` : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                              <span className="font-semibold text-emerald-700">{m.passedGradeA}</span> / <span className="text-amber-700">{m.reworkTotal}</span> / <span className="text-red-700">{m.gradeBTotal}</span>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#474D52]">
                              {m.steamedPcs} Uap • FG {m.fgScannedInA + m.fgScannedInB}
                            </td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

const ChevronUpIcon = () => <ChevronDown className="h-4 w-4 rotate-180" />;
