import React, { useMemo, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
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
import { AloraSelect, EmptyState, EntityThumbnail, StatusBadge } from '../../components/shared';
import { buildSpkMonitoringRows } from './spkMetricsHelper';
import {
  SPK_MONITORING_STATUS_BADGE,
  SPK_MONITORING_STATUS_BORDER,
  SpkMonitoringDesktopCards,
  spkActiveNumClass,
} from './SpkMonitoringDesktopCards';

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

export const SpkMonitoringTable: React.FC<SpkMonitoringTableProps> = (props) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SpkStatus>('all');
  const [expandedSpkIds, setExpandedSpkIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of props.spks) init[s.id] = true;
    return init;
  });
  const [mobileExpandedSpkIds, setMobileExpandedSpkIds] = useState<Record<string, boolean>>({});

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

  const handleToggleDesktopSpk = (spkId: string) => {
    setExpandedSpkIds((prev) => ({ ...prev, [spkId]: !(prev[spkId] ?? true) }));
  };

  return (
    <div className="rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-alora-border bg-alora-linen px-5 py-4">
        <div>
          <h2 className="alora-type-subheading">Daftar SPK &amp; Progres Lini</h2>
          <p className="alora-type-caption mt-0.5">Klik baris SPK untuk rincian per motif kain</p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#334155]" />
            <input
              type="text"
              aria-label="Cari SPK, model, atau motif"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari SPK, model, motif..."
              className="min-h-11 w-full rounded-xl border border-alora-border-strong bg-white py-2 pr-3 pl-9 text-xs text-[#14171A] focus:border-alora-navy focus:outline-none sm:min-h-10"
            />
          </div>
          <AloraSelect
            aria-label="Filter status SPK"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SpkStatus)}
            className="w-full min-w-0 font-semibold sm:w-44"
          >
            <option value="all">Semua Status</option>
            <option value="planned">Rencana</option>
            <option value="cutting">Meja Gelar</option>
            <option value="in_progress">Berjalan</option>
            <option value="completed">Selesai</option>
          </AloraSelect>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada SPK yang sesuai filter."
            description="Ubah kata kunci pencarian, filter status SPK, atau buat SPK cutting baru."
          />
        </div>
      ) : (
        <>
          {/* Mobile Card List (< md) — Recessed Warm Stone tray with independent SPK cards */}
          <div className="space-y-3.5 rounded-b-2xl bg-alora-stone/85 p-3.5 md:hidden">
            {rows.map(({ spk, model, motifs, totals }, rowIdx) => {
              const isOpen = mobileExpandedSpkIds[spk.id] ?? rowIdx === 0;
              const badge = SPK_MONITORING_STATUS_BADGE[spk.status];
              const pct =
                totals.cutPcs > 0
                  ? Math.min(100, Math.round(((totals.steamedPcs + totals.gradeBTotal) / totals.cutPcs) * 100))
                  : 0;

              return (
                <div
                  key={spk.id}
                  data-spk-card={spk.spkCode}
                  className={`space-y-3 overflow-hidden rounded-2xl border border-alora-border-strong border-l-4 ${SPK_MONITORING_STATUS_BORDER[spk.status]} bg-white p-3.5 shadow-sm`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setMobileExpandedSpkIds((prev) => ({ ...prev, [spk.id]: !isOpen }))}
                    className="flex w-full items-start justify-between gap-2 text-left"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <EntityThumbnail
                        src={model?.samplePhotoUrl}
                        alt={model?.modelName ?? spk.modelId}
                        fallbackCode={model?.modelCode ?? spk.spkCode}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-bold text-alora-navy">{spk.spkCode}</span>
                          <StatusBadge label={badge.label} tone={badge.tone} />
                          {spk.titikKancing > 0 && (
                            <StatusBadge label={`${spk.titikKancing} Titik`} tone="gold" mono />
                          )}
                        </div>
                        <div className="mt-1 text-sm font-semibold text-[#14171A]">
                          {model ? model.modelName : spk.modelId}
                        </div>
                        <div className="text-[11px] text-[#334155]">
                          {motifs.length} Motif • {formatDateWib(spk.createdAt)}
                        </div>
                      </div>
                    </div>
                    <span className="rounded-lg border border-alora-border bg-alora-linen p-1.5 text-[#334155]">
                      <ChevronDown className="alora-chevron h-4 w-4" data-open={isOpen} />
                    </span>
                  </button>

                  <div className="grid grid-cols-4 divide-x divide-alora-border rounded-xl border border-alora-border bg-alora-linen py-2 text-center font-mono text-[11px] tabular-nums">
                    <div className="px-1">
                      <div className="font-sans text-[10px] font-medium text-alora-muted">Roll</div>
                      <div className="mt-0.5 font-bold text-[#14171A]">{totals.rollsScannedOut}/{totals.targetRolls}</div>
                    </div>
                    <div className="px-1">
                      <div className="font-sans text-[10px] font-medium text-alora-muted">Potong</div>
                      <div className={`mt-0.5 ${spkActiveNumClass(totals.cutPcs)}`}>{totals.cutPcs}</div>
                    </div>
                    <div className="px-1">
                      <div className="font-sans text-[10px] font-medium text-alora-muted">QC A</div>
                      <div className={`mt-0.5 ${totals.passedGradeA > 0 ? 'font-bold text-alora-success' : 'text-[#526071]'}`}>
                        {totals.passedGradeA}
                      </div>
                    </div>
                    <div className="px-1">
                      <div className="font-sans text-[10px] font-medium text-alora-muted">Uap/FG</div>
                      <div className={`mt-0.5 leading-tight ${spkActiveNumClass(totals.steamedPcs)}`}>
                        {totals.steamedPcs}
                        <span className="block text-[9px] font-medium text-alora-passive">{pct}%</span>
                      </div>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="space-y-2 border-l-2 border-alora-gold/80 pl-2.5">
                      {motifs.map((m) => (
                        <div key={m.spkMotif.id} className="rounded-xl border border-alora-border bg-alora-linen/75 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <EntityThumbnail src={m.motifPhotoUrl} alt={m.motifLabel} fallbackCode={m.motifCode} size="xs" />
                              <span className="truncate font-semibold text-[#14171A]">{m.motifLabel}</span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] text-[#334155]">{m.motifCode}</span>
                          </div>
                          <div className="mt-1.5 flex flex-wrap gap-2 font-mono text-[11px] tabular-nums text-[#334155]">
                            <span>Potong: <strong className={spkActiveNumClass(m.cutPcs)}>{m.cutPcs}</strong></span>
                            <span>• Jahit: <strong className={spkActiveNumClass(m.sewnAssignedNet)}>{m.sewnAssignedNet}</strong></span>
                            {spk.titikKancing > 0 && (
                              <span>• Kancing: <strong className={spkActiveNumClass(m.buttonedPcs)}>{m.buttonedPcs}</strong></span>
                            )}
                            <span>
                              • A/Rwk/B:{' '}
                              <strong className={m.passedGradeA > 0 ? 'text-alora-success' : 'text-[#526071]'}>{m.passedGradeA}</strong>
                              /<span className={m.reworkTotal > 0 ? 'font-semibold text-alora-warning-ink' : 'text-[#526071]'}>{m.reworkTotal}</span>
                              /<strong className={m.gradeBTotal > 0 ? 'text-alora-danger' : 'text-[#526071]'}>{m.gradeBTotal}</strong>
                            </span>
                            {m.yardsReturned > 0 && (
                              <span className="font-semibold text-alora-danger">• Retur {formatQty(m.yardsReturned, 'yd')}</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <SpkMonitoringDesktopCards
            rows={rows}
            expandedSpkIds={expandedSpkIds}
            onToggleSpk={handleToggleDesktopSpk}
          />
        </>
      )}
    </div>
  );
};
