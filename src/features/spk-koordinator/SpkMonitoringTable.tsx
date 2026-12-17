import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SpkCancelEligibilityDataset } from '../../domain/spkMotifEditGuards';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import type {
  AddMotifToSpkPayload, CancelSpkPayload, RemoveMotifFromSpkPayload,
  ResumePausedSpkPayload, UpdateSpkMotifTargetRollsPayload,
} from '../../store/storeTypes';
import {
  isMultiWarehouseEnabled, type ActionResult, type ButtoningAssignment, type CustomerReturn,
  type FabricMotif, type FabricRoll, type FinishedGoodsBatch, type InventoryTransaction,
  type MasterModel, type OutboundLog, type PieceRateLedgerRow, type ProductionSpk,
  type QcInProcessLog, type QcInspection, type RemnantPermakTx, type SewingAssignment,
  type SpkMotifItem, type SpkStatus, type SteamEntry, type WarehouseSite, type WasteLog,
} from '../../types';
import { formatDateWib, formatQty, formatSpkPausedDaysBadge } from '../../utils/formatters';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import { resolveSpkWarehouseCode } from './spkCreateWarehouseHelper';
import {
  AloraSelect, EmptyState, EntityThumbnail, ListLoadMoreBar,
  ListSearchBar, StatusBadge, useFilterScopedLimit,
} from '../../components/shared';
import { buildSpkCancelEligibilityDataset, useActiveSpkDialogMap } from './spkActiveDialogState';
import { buildSpkMonitoringRows } from './spkMetricsHelper';
import {
  SPK_MONITORING_STATUS_BADGE,
  SPK_MONITORING_STATUS_BORDER,
  SpkMonitoringDesktopCards,
  spkActiveNumClass,
} from './SpkMonitoringDesktopCards';
import { SpkMotifEditControls } from './SpkMotifEditControls';
import { SpkPausedBanner } from './SpkPausedBanner';

const SPK_PAGE_STEP = 25;

export interface SpkExternalFilterRequest {
  seq: number;
  searchQuery?: string;
  statusFilter?: 'all' | SpkStatus;
  expandSpkId?: string;
}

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
  qcInProcessLogs?: QcInProcessLog[];
  outboundLogs?: OutboundLog[];
  customerReturns?: CustomerReturn[];
  pieceRateLedger?: PieceRateLedgerRow[];
  remnantPermakTxs?: RemnantPermakTx[];
  inventoryTransactions?: InventoryTransaction[];
  wasteLogs?: WasteLog[]; warehouses?: readonly WarehouseSite[]; canWriteSpk?: boolean;
  onAddMotifToSpk?: (payload: AddMotifToSpkPayload) => ActionResult<SpkMotifItem>;
  onUpdateSpkMotifTargetRolls?: (
    payload: UpdateSpkMotifTargetRollsPayload
  ) => ActionResult<SpkMotifItem>;
  onRemoveMotifFromSpk?: (payload: RemoveMotifFromSpkPayload) => ActionResult;
  onCancelSpk?: (payload: CancelSpkPayload) => ActionResult<ProductionSpk>;
  onResumePausedSpk?: (payload: ResumePausedSpkPayload) => ActionResult<ProductionSpk>;
  onFeedback?: (fb: { ok: boolean; text: string }) => void;
  afterServerConfirm?: AfterServerConfirmFn;
  initialSearch?: string;
  externalFilterRequest?: SpkExternalFilterRequest | null;
}

export const SpkMonitoringTable: React.FC<SpkMonitoringTableProps> = (props) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true;
  const warehouses = props.warehouses ?? optionalStore?.warehouses;
  const resolvedAfterConfirm = props.afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const [activeResumeSpkIds, handleResumeDialogChange] = useActiveSpkDialogMap();
  const [activeEditSpkIds, handleEditDialogChange] = useActiveSpkDialogMap();
  const [searchQuery, setSearchQuery] = useState(props.initialSearch ?? '');
  const [statusFilter, setStatusFilter] = useState<'all' | SpkStatus>('all');
  const filterKey = `${searchQuery}__${statusFilter}`;
  const [visibleLimit, handleLoadMore] = useFilterScopedLimit(filterKey, SPK_PAGE_STEP);
  const lastExternalFilterSeqRef = useRef(0);

  const [expandedSpkIds, setExpandedSpkIds] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const s of props.spks) init[s.id] = true;
    return init;
  });
  const [mobileExpandedSpkIds, setMobileExpandedSpkIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const req = props.externalFilterRequest;
    if (!req || req.seq === lastExternalFilterSeqRef.current) return;
    lastExternalFilterSeqRef.current = req.seq;
    if (req.searchQuery !== undefined) setSearchQuery(req.searchQuery);
    if (req.statusFilter !== undefined) setStatusFilter(req.statusFilter);
    if (req.expandSpkId) {
      const targetId = req.expandSpkId;
      setExpandedSpkIds((prev) => ({ ...prev, [targetId]: true }));
      setMobileExpandedSpkIds((prev) => ({ ...prev, [targetId]: true }));
    }
  }, [props.externalFilterRequest]);

  const allRows = useMemo(() => buildSpkMonitoringRows(props), [props]);

  const guardDataset = useMemo<SpkCancelEligibilityDataset>(
    () => buildSpkCancelEligibilityDataset(props),
    [props]
  );

  const rows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((entry) => {
      const hasActiveDialog =
        Boolean(activeResumeSpkIds[entry.spk.id]) || Boolean(activeEditSpkIds[entry.spk.id]);
      if (statusFilter !== 'all' && entry.spk.status !== statusFilter && !hasActiveDialog) return false;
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
  }, [allRows, searchQuery, statusFilter, activeResumeSpkIds, activeEditSpkIds]);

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
          <>
            <label htmlFor="spk-monitoring-status-filter" className="sr-only">Filter status SPK</label>
            <AloraSelect
              id="spk-monitoring-status-filter"
              aria-label="Filter status SPK"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | SpkStatus)}
              className="w-full min-w-0 font-semibold sm:w-48"
            >
              <option value="all">Semua Status</option>
              <option value="planned">Rencana</option>
              <option value="cutting">Proses Cutting</option>
              <option value="ditunda_kain_cacat">Ditunda (Kain Cacat)</option>
              <option value="in_progress">Berjalan</option>
              <option value="partial_warehouse">Sebagian Gudang</option>
              <option value="completed">Selesai</option>
              <option value="cancelled">Batal</option>
            </AloraSelect>
          </>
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
          <div className="md:max-h-[65vh] md:overflow-y-auto">
            {/* Mobile Card List (< md) — Recessed Warm Stone tray with independent SPK cards */}
            <div className="space-y-3.5 bg-alora-stone/85 p-2 sm:p-3.5 md:hidden">
              {visibleRows.map(({ spk, model, motifs, totals }, rowIdx) => {
                const isOpen = mobileExpandedSpkIds[spk.id] ?? rowIdx === 0;
                const badge = SPK_MONITORING_STATUS_BADGE[spk.status];
                const pausedBadge =
                  spk.status === 'ditunda_kain_cacat' ? formatSpkPausedDaysBadge(spk.pausedAt) : null;
                const pct =
                  totals.cutPcs > 0
                    ? Math.min(100, Math.round(((totals.passedGradeA + totals.gradeBTotal + totals.rejectTotal) / totals.cutPcs) * 100))
                    : 0;

                return (
                  <div
                    key={spk.id}
                    data-spk-card={spk.spkCode}
                    className={`space-y-3 overflow-hidden rounded-2xl border border-alora-border-strong border-l-4 ${SPK_MONITORING_STATUS_BORDER[spk.status]} bg-white p-2.5 shadow-sm sm:p-3.5`}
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
                            {showWh ? <StatusBadge label={resolveSpkWarehouseCode(spk.warehouseId, warehouses)} tone="neutral" size="sm" /> : null}
                            <StatusBadge label={badge.label} tone={badge.tone} />
                            {pausedBadge && <StatusBadge label={pausedBadge} tone="warning" />}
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
                        <div className="text-xs font-medium text-alora-muted">Uap / Jadi</div>
                        <div className={`mt-0.5 leading-tight ${spkActiveNumClass(totals.steamedPcs)}`}>
                          {totals.steamedPcs}
                          <span className="block text-xs font-medium text-alora-passive">{pct}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-alora-border bg-alora-linen/75 px-3 py-1.5 text-xs tabular-nums">
                      <span className="text-[#334155]">
                        Jahit: <strong className={spkActiveNumClass(totals.sewnAssignedNet)}>{totals.sewnAssignedNet} Pcs</strong>
                      </span>
                      <span className="text-[#334155]">
                        Kancing:{' '}
                        {spk.titikKancing > 0 ? (
                          <strong className={spkActiveNumClass(totals.buttonedPcs)}>
                            {totals.buttonedPcs} Pcs{' '}
                            <span className="font-normal text-alora-passive">({spk.titikKancing} Titik)</span>
                          </strong>
                        ) : (
                          <span className="text-alora-passive">—</span>
                        )}
                      </span>
                      {totals.rejectTotal > 0 && (
                        <span className="font-semibold text-alora-danger">
                          Reject: {totals.rejectTotal} Pcs
                        </span>
                      )}
                    </div>

                    {(spk.status === 'ditunda_kain_cacat' || Boolean(activeResumeSpkIds[spk.id])) && (
                      <SpkPausedBanner
                        spk={spk}
                        canWriteSpk={Boolean(props.canWriteSpk)}
                        onResumePausedSpk={props.onResumePausedSpk}
                        onFeedback={props.onFeedback}
                        afterServerConfirm={resolvedAfterConfirm}
                        onActiveDialogChange={handleResumeDialogChange}
                      />
                    )}

                    {spk.status === 'cancelled' && spk.cancelReason && (
                      <div className="rounded-xl border border-alora-danger-border bg-alora-danger-soft px-3 py-2 text-xs text-alora-danger-ink">
                        <strong className="font-semibold">Alasan Batal:</strong> {spk.cancelReason}
                      </div>
                    )}

                    {isOpen && (
                      <div className="space-y-2 border-l-2 border-alora-gold/80 pl-2 sm:pl-2.5">
                        {motifs.map((m) => (
                          <div key={m.spkMotif.id} className="rounded-xl border border-alora-border bg-alora-linen/75 p-2.5 text-xs sm:p-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <EntityThumbnail src={m.motifPhotoUrl} alt={m.motifLabel} fallbackCode={m.motifCode} size="xs" />
                                <span className="min-w-0 break-words leading-snug font-semibold text-[#14171A]">{m.motifLabel}</span>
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
                                • A / Jahit Ulang / B:{' '}
                                <strong className={m.passedGradeA > 0 ? 'text-alora-success' : 'text-[#526071]'}>{m.passedGradeA}</strong>
                                /<span className={m.reworkTotal > 0 ? 'font-semibold text-alora-warning-ink' : 'text-[#526071]'}>{m.reworkTotal}</span>
                                /<strong className={m.gradeBTotal > 0 ? 'text-alora-danger' : 'text-[#526071]'}>{m.gradeBTotal}</strong>
                              </span>
                              {m.rejectTotal > 0 && (
                                <span className="font-semibold text-alora-danger">• Reject {m.rejectTotal}</span>
                              )}
                              {m.yardsReturned > 0 && (
                                <span className="font-semibold text-alora-danger">• Retur {formatQty(m.yardsReturned, 'yd')}</span>
                              )}
                            </div>
                          </div>
                        ))}
                        {((props.canWriteSpk && spk.status !== 'completed' && spk.status !== 'cancelled') || Boolean(activeEditSpkIds[spk.id])) && (
                          <SpkMotifEditControls
                            spk={spk}
                            motifs={motifs}
                            fabricMotifs={props.fabricMotifs}
                            guardDataset={guardDataset}
                            canWriteSpk={Boolean(props.canWriteSpk)}
                            onAddMotifToSpk={props.onAddMotifToSpk}
                            onUpdateSpkMotifTargetRolls={props.onUpdateSpkMotifTargetRolls}
                            onRemoveMotifFromSpk={props.onRemoveMotifFromSpk}
                            onCancelSpk={props.onCancelSpk}
                            onFeedback={props.onFeedback}
                            afterServerConfirm={resolvedAfterConfirm}
                            onActiveDialogChange={handleEditDialogChange}
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <SpkMonitoringDesktopCards
              rows={visibleRows} warehouses={warehouses}
              expandedSpkIds={expandedSpkIds}
              onToggleSpk={handleToggleDesktopSpk}
              canWriteSpk={Boolean(props.canWriteSpk)}
              fabricMotifs={props.fabricMotifs}
              guardDataset={guardDataset}
              onAddMotifToSpk={props.onAddMotifToSpk}
              onUpdateSpkMotifTargetRolls={props.onUpdateSpkMotifTargetRolls}
              onRemoveMotifFromSpk={props.onRemoveMotifFromSpk}
              onCancelSpk={props.onCancelSpk}
              onResumePausedSpk={props.onResumePausedSpk}
              onFeedback={props.onFeedback}
              afterServerConfirm={resolvedAfterConfirm}
              activeResumeSpkIds={activeResumeSpkIds}
              activeEditSpkIds={activeEditSpkIds}
              onResumeDialogChange={handleResumeDialogChange}
              onEditDialogChange={handleEditDialogChange}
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
