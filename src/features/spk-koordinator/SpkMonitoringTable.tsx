import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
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
import {
  AloraSelect,
  EmptyState,
  EntityThumbnail,
  ListLoadMoreBar,
  ListSearchBar,
  StatusBadge,
  useFilterScopedLimit,
} from '../../components/shared';
import { buildSpkMonitoringRows } from './spkMetricsHelper';
import {
  SPK_MONITORING_STATUS_BADGE,
  SPK_MONITORING_STATUS_BORDER,
  SpkMonitoringDesktopCards,
  spkActiveNumClass,
} from './SpkMonitoringDesktopCards';

const SPK_PAGE_STEP = 25;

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
  initialSearch?: string;
}

export const SpkMonitoringTable: React.FC<SpkMonitoringTableProps> = (props) => {
  const [searchQuery, setSearchQuery] = useState(props.initialSearch ?? '');
  const [statusFilter, setStatusFilter] = useState<'all' | SpkStatus>('all');
  const filterKey = `${searchQuery}__${statusFilter}`;
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(filterKey, SPK_PAGE_STEP);

  const [expandedSpkIds, setExpandedSpkIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of props.spks) init[s.id] = true;
    return init;
  });
  const [mobileExpandedSpkIds, setMobileExpandedSpkIds] = useState<Record<string, boolean>>({});

  const allRows = useMemo(() => buildSpkMonitoringRows(props), [props]);

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((entry) => {
      if (statusFilter !== 'all' && entry.spk.status !== statusFilter) return false;
      if (!q) return true;
      return Boolean(
        entry.spk.spkCode.toLowerCase().includes(q) ||
          entry.model?.modelCode.toLowerCase().includes(q) ||
          entry.model?.modelName.toLowerCase().includes(q) ||
          entry.motifs.some(
            (m) => m.motifLabel.toLowerCase().includes(q) || m.motifCode.toLowerCase().includes(q)
          )
      );
    });
  }, [allRows, searchQuery, statusFilter]);

  const visibleRows = useMemo(() => rows.slice(0, visibleLimit), [rows, visibleLimit]);

  const handleToggleDesktopSpk = (spkId: string) => {
    setExpandedSpkIds((prev) => ({ ...prev, [spkId]: !(prev[spkId] ?? true) }));
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-alora-border bg-white shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-alora-border bg-alora-linen px-5 py-4">
        <div>
          <h2 className="alora-type-subheading">Daftar SPK &amp; Progres Lini</h2>
          <p className="alora-type-caption mt-0.5">Klik baris SPK untuk rincian per motif kain</p>
        </div>
      </div>

      <ListSearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Cari SPK, model, atau motif..."
        ariaLabel="Cari SPK, model, atau motif"
        shownCount={rows.length}
        totalCount={allRows.length}
        unitLabel="SPK"
        filterSlot={
          <AloraSelect
            aria-label="Filter status SPK"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SpkStatus)}
            className="w-full min-w-0 font-semibold sm:w-48"
          >
            <option value="all">Semua Status</option>
            <option value="planned">Rencana</option>
            <option value="cutting">Meja Gelar</option>
            <option value="in_progress">Berjalan</option>
            <option value="partial_warehouse">Sebagian Gudang</option>
            <option value="completed">Selesai</option>
          </AloraSelect>
        }
      />

      {rows.length === 0 ? (
        <div className="p-4">
          <EmptyState
            title="Belum ada SPK yang sesuai filter."
            description="Ubah kata kunci pencarian, filter status SPK, atau buat SPK cutting baru."
          />
        </div>
      ) : (
        <>
          <div className="max-h-[65vh] overflow-y-auto">
            {/* Mobile Card List (< md) — Recessed Warm Stone tray with independent SPK cards */}
            <div className="space-y-3.5 bg-alora-stone/85 p-3.5 md:hidden">
              {visibleRows.map(({ spk, model, motifs, totals }, rowIdx) => {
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
                          fallbackSrc={motifs[0]?.motifPhotoUrl}
                          secondaryItems={motifs.map((item) => ({
                            src: item.motifPhotoUrl,
                            alt: item.motifLabel,
                            fallbackCode: item.motifCode,
                          }))}
                          alt={model?.modelName ?? spk.modelId}
                          fallbackCode={model?.modelCode ?? spk.spkCode}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-alora-navy">{spk.spkCode}</span>
                            <StatusBadge label={badge.label} tone={badge.tone} />
                            {spk.titikKancing > 0 && (
                              <StatusBadge label={`${spk.titikKancing} Titik`} tone="gold" />
                            )}
                          </div>
                          <div className="mt-1 text-sm font-semibold text-[#14171A]">
                            {model ? model.modelName : spk.modelId}
                          </div>
                          <div className="text-xs tabular-nums text-[#334155]">
                            {motifs.length} Motif • {formatDateWib(spk.createdAt)}
                          </div>
                        </div>
                      </div>
                      <span className="rounded-lg border border-alora-border bg-alora-linen p-1.5 text-[#334155]">
                        <ChevronDown className="alora-chevron h-4 w-4" data-open={isOpen} />
                      </span>
                    </button>

                    <div className="grid grid-cols-4 divide-x divide-alora-border rounded-xl border border-alora-border bg-alora-linen py-2 text-center text-xs tabular-nums">
                      <div className="px-1">
                        <div className="text-xs font-medium text-alora-muted">Roll</div>
                        <div className="mt-0.5 font-bold text-[#14171A]">{totals.rollsScannedOut}/{totals.targetRolls}</div>
                      </div>
                      <div className="px-1">
                        <div className="text-xs font-medium text-alora-muted">Potong</div>
                        <div className={`mt-0.5 ${spkActiveNumClass(totals.cutPcs)}`}>{totals.cutPcs}</div>
                      </div>
                      <div className="px-1">
                        <div className="text-xs font-medium text-alora-muted">QC A</div>
                        <div className={`mt-0.5 ${totals.passedGradeA > 0 ? 'font-bold text-alora-success' : 'text-[#526071]'}`}>
                          {totals.passedGradeA}
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="text-xs font-medium text-alora-muted">Uap/FG</div>
                        <div className={`mt-0.5 leading-tight ${spkActiveNumClass(totals.steamedPcs)}`}>
                          {totals.steamedPcs}
                          <span className="block text-xs font-medium text-alora-passive">{pct}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen/75 px-3 py-1.5 text-xs tabular-nums">
                      <span className="text-[#334155]">
                        Jahit: <strong className={spkActiveNumClass(totals.sewnAssignedNet)}>{totals.sewnAssignedNet} Pcs</strong>
                      </span>
                      <span className="text-[#334155]">
                        Kancing:{' '}
                        {spk.titikKancing > 0 ? (
                          <strong className={spkActiveNumClass(totals.buttonedPcs)}>
                            {totals.buttonedPcs} Pcs{' '}
                            <span className="font-normal text-alora-passive">({spk.titikKancing} ttk)</span>
                          </strong>
                        ) : (
                          <span className="text-alora-passive">—</span>
                        )}
                      </span>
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
                              <span className="shrink-0 font-mono text-xs text-[#334155]">{m.motifCode}</span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-2 text-xs tabular-nums text-[#334155]">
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
              rows={visibleRows}
              expandedSpkIds={expandedSpkIds}
              onToggleSpk={handleToggleDesktopSpk}
            />
          </div>

          <ListLoadMoreBar
            shownCount={visibleRows.length}
            totalCount={rows.length}
            step={SPK_PAGE_STEP}
            unitLabel="SPK"
            onLoadMore={handleLoadMore}
          />
        </>
      )}
    </div>
  );
};
