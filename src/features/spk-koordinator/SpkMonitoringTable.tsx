import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SpkCancelEligibilityDataset } from '../../domain/spkMotifEditGuards';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import type {
  AddMotifToSpkPayload, CancelSpkPayload, DropReturnedSpkMotifPayload, RemoveMotifFromSpkPayload,
  ResumePausedSpkPayload, UpdateSpkMotifTargetRollsPayload,
} from '../../store/storeTypes';
import {
  isMultiWarehouseEnabled, type ActionResult, type ButtoningAssignment, type CustomerReturn,
  type FabricMotif, type FabricRoll, type FinishedGoodsBatch, type InventoryTransaction,
  type MasterModel, type OutboundLog, type PieceRateLedgerRow, type ProductionSpk,
  type QcInProcessLog, type QcInspection, type RemnantPermakTx, type SewingAssignment,
  type SpkMotifItem, type SpkStatus, type SteamEntry, type WarehouseSite, type WasteLog,
} from '../../types';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  AloraSelect, EmptyState, ListLoadMoreBar,
  ListSearchBar, useFilterScopedLimit,
} from '../../components/shared';
import { buildSpkCancelEligibilityDataset, useActiveSpkDialogMap } from './spkActiveDialogState';
import { buildSpkMonitoringRows } from './spkMetricsHelper';
import { SpkMonitoringDesktopCards } from './SpkMonitoringDesktopCards';
import { SpkMonitoringMobileCard } from './SpkMonitoringMobileCard';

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
  onDropReturnedSpkMotif?: (payload: DropReturnedSpkMotifPayload) => ActionResult<SpkMotifItem>;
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
  const [urgentOnly, setUrgentOnly] = useState(false);
  const filterKey = `${searchQuery}__${statusFilter}__${urgentOnly}`;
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
    const prioritized = [...allRows.filter((e) => e.spk.isUrgent), ...allRows.filter((e) => !e.spk.isUrgent)];
    return prioritized.filter((entry) => {
      const hasActiveDialog =
        Boolean(activeResumeSpkIds[entry.spk.id]) || Boolean(activeEditSpkIds[entry.spk.id]);
      if (statusFilter !== 'all' && entry.spk.status !== statusFilter && !hasActiveDialog) return false;
      if (urgentOnly && !entry.spk.isUrgent) return false;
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
  }, [allRows, searchQuery, statusFilter, urgentOnly, activeResumeSpkIds, activeEditSpkIds]);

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
            <label htmlFor="spk-monitoring-urgent-only" className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${urgentOnly ? 'border-alora-danger-border bg-alora-danger-soft text-alora-danger-ink' : 'border-alora-border-strong bg-white text-[#14171A]'}`}>
              <input id="spk-monitoring-urgent-only" type="checkbox" name="spkUrgentOnly" checked={urgentOnly} onChange={(e) => setUrgentOnly(e.target.checked)} className="h-4 w-4 accent-[#0B1D3A]" />
              Hanya Urgent
            </label>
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
          <div className="lg:max-h-[65vh] lg:overflow-y-auto">
            {/* Mobile Card List (< lg) — Recessed Warm Stone tray with independent SPK cards */}
            <div className="alora-odd-last-full grid grid-cols-1 items-start gap-3.5 bg-alora-stone/85 p-2 sm:p-3.5 md:grid-cols-2 lg:hidden">
              {visibleRows.map((row, rowIdx) => (
                <SpkMonitoringMobileCard
                  key={row.spk.id}
                  row={row}
                  isOpen={mobileExpandedSpkIds[row.spk.id] ?? rowIdx === 0}
                  onToggle={() => setMobileExpandedSpkIds((prev) => ({ ...prev, [row.spk.id]: !(prev[row.spk.id] ?? rowIdx === 0) }))}
                  showWh={showWh}
                  warehouses={warehouses}
                  canWriteSpk={Boolean(props.canWriteSpk)}
                  fabricMotifs={props.fabricMotifs}
                  guardDataset={guardDataset}
                  onAddMotifToSpk={props.onAddMotifToSpk}
                  onUpdateSpkMotifTargetRolls={props.onUpdateSpkMotifTargetRolls}
                  onRemoveMotifFromSpk={props.onRemoveMotifFromSpk}
                  onDropReturnedSpkMotif={props.onDropReturnedSpkMotif}
                  onCancelSpk={props.onCancelSpk}
                  onResumePausedSpk={props.onResumePausedSpk}
                  onFeedback={props.onFeedback}
                  afterServerConfirm={resolvedAfterConfirm}
                  resumeDialogActive={Boolean(activeResumeSpkIds[row.spk.id])}
                  editDialogActive={Boolean(activeEditSpkIds[row.spk.id])}
                  onResumeDialogChange={handleResumeDialogChange}
                  onEditDialogChange={handleEditDialogChange}
                />
              ))}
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
              onDropReturnedSpkMotif={props.onDropReturnedSpkMotif}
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
