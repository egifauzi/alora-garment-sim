import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { SpkCancelEligibilityDataset } from '../../domain/spkMotifEditGuards';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import type {
  AddMotifToSpkPayload,
  CancelSpkPayload,
  DropReturnedSpkMotifPayload,
  RemoveMotifFromSpkPayload,
  ResumePausedSpkPayload,
  UpdateSpkMotifTargetRollsPayload,
} from '../../store/storeTypes';
import { isMultiWarehouseEnabled, type ActionResult, type FabricMotif, type ProductionSpk, type SpkMotifItem, type SpkStatus, type WarehouseSite } from '../../types';
import { formatQty, formatSpkPausedDaysBadge } from '../../utils/formatters';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type { BadgeTone } from '../../components/shared';
import { useOptionalAloraStore } from '../../store/useAloraStore';
import {
  useActiveSpkDialogMap,
  type OnSpkActiveDialogChange,
  type SpkActiveDialogMap,
} from './spkActiveDialogState';
import { resolveSpkWarehouseCode } from './spkCreateWarehouseHelper';
import type { SpkAggregateRow } from './spkMetricsHelper';
import { SpkMotifEditControls } from './SpkMotifEditControls';
import { SpkPausedBanner } from './SpkPausedBanner';

export const SPK_MONITORING_STATUS_BADGE: Record<
  SpkStatus,
  { label: string; tone: BadgeTone }
> = {
  planned: { label: 'Rencana', tone: 'neutral' },
  cutting: { label: 'Proses Cutting', tone: 'warning' },
  ditunda_kain_cacat: { label: 'Ditunda (Kain Cacat)', tone: 'warning' },
  in_progress: { label: 'Berjalan', tone: 'navy' },
  partial_warehouse: { label: 'Sebagian Gudang', tone: 'info' },
  completed: { label: 'Selesai', tone: 'success' },
  cancelled: { label: 'Batal', tone: 'danger' },
};

export const SPK_MONITORING_STATUS_BORDER: Record<SpkStatus, string> = {
  planned: 'border-l-alora-planned',
  cutting: 'border-l-alora-gold',
  ditunda_kain_cacat: 'border-l-alora-warning',
  in_progress: 'border-l-alora-navy',
  partial_warehouse: 'border-l-alora-info',
  completed: 'border-l-alora-success',
  cancelled: 'border-l-alora-danger',
};

export const spkActiveNumClass = (n: number): string =>
  n > 0 ? 'font-bold text-alora-navy' : 'text-[#526071]';

export interface SpkMonitoringDesktopCardsProps {
  rows: SpkAggregateRow[];
  warehouses?: readonly WarehouseSite[];
  expandedSpkIds: Record<string, boolean>;
  onToggleSpk: (spkId: string) => void;
  canWriteSpk?: boolean;
  fabricMotifs?: FabricMotif[];
  guardDataset?: SpkCancelEligibilityDataset;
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
  activeResumeSpkIds?: SpkActiveDialogMap;
  activeEditSpkIds?: SpkActiveDialogMap;
  onResumeDialogChange?: OnSpkActiveDialogChange;
  onEditDialogChange?: OnSpkActiveDialogChange;
}

const SpkDesktopColGroup: React.FC = () => (
  <colgroup>
    <col className="w-[28%]" />
    <col className="w-[12%]" />
    <col className="w-[9%]" />
    <col className="w-[8%]" />
    <col className="w-[8%]" />
    <col className="w-[10%]" />
    <col className="w-[11%]" />
    <col className="w-[14%]" />
  </colgroup>
);

export const SpkMonitoringDesktopCards: React.FC<SpkMonitoringDesktopCardsProps> = ({
  rows,
  warehouses: warehousesProp,
  expandedSpkIds,
  onToggleSpk,
  canWriteSpk = false,
  fabricMotifs,
  guardDataset,
  onAddMotifToSpk,
  onUpdateSpkMotifTargetRolls,
  onRemoveMotifFromSpk,
  onDropReturnedSpkMotif,
  onCancelSpk,
  onResumePausedSpk,
  onFeedback,
  afterServerConfirm,
  activeResumeSpkIds,
  activeEditSpkIds,
  onResumeDialogChange,
  onEditDialogChange,
}) => {
  const optionalStore = useOptionalAloraStore();
  const showWh = optionalStore ? isMultiWarehouseEnabled(optionalStore.companySettings) : true;
  const warehouses = warehousesProp ?? optionalStore?.warehouses;
  const resolvedAfterConfirm = afterServerConfirm ?? optionalStore?.afterServerConfirm;
  const [localResumeIds, handleLocalResumeChange] = useActiveSpkDialogMap();
  const [localEditIds, handleLocalEditChange] = useActiveSpkDialogMap();
  const resolvedResumeIds = activeResumeSpkIds ?? localResumeIds;
  const resolvedEditIds = activeEditSpkIds ?? localEditIds;
  const resolvedOnResumeChange = onResumeDialogChange ?? handleLocalResumeChange;
  const resolvedOnEditChange = onEditDialogChange ?? handleLocalEditChange;
  return (
  <div className="hidden overflow-x-auto bg-alora-stone/85 p-4 lg:block">
    <div className="min-w-[860px] space-y-3.5">
      <div className="sticky top-0 z-10 overflow-hidden rounded-xl border border-alora-navy bg-alora-navy">
        <table className="w-full table-fixed border-collapse text-left text-xs">
          <SpkDesktopColGroup />
          <thead>
            <tr className="border-b border-alora-gold/40 text-xs font-semibold tracking-[0.01em] text-white">
              <th className="px-4 py-3">SPK / Motif Kain</th>
              <th className="px-3 py-3 text-right">Roll (Out/Target)</th>
              <th className="px-3 py-3 text-right">Retur Kain</th>
              <th className="px-3 py-3 text-right">Cutting</th>
              <th className="px-3 py-3 text-right">Jahit</th>
              <th className="px-3 py-3 text-right">Kancing</th>
              <th className="px-3 py-3 text-right">QC (A / Jahit Ulang / B)</th>
              <th className="px-3 py-3 text-right">Uap &amp; Barang Jadi</th>
            </tr>
          </thead>
        </table>
      </div>

      {rows.map(({ spk, model, motifs, totals }) => {
        const isOpen = expandedSpkIds[spk.id] ?? true;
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
            className={`overflow-hidden rounded-xl border border-alora-border-strong border-l-4 ${SPK_MONITORING_STATUS_BORDER[spk.status]} bg-white shadow-sm`}
          >
            <table className="w-full table-fixed border-collapse text-left alora-type-table">
              <SpkDesktopColGroup />
              <tbody className="divide-y divide-alora-border bg-white">
                <tr
                  onClick={() => onToggleSpk(spk.id)}
                  className={`cursor-pointer bg-alora-linen/70 transition-colors hover:bg-alora-linen ${
                    isOpen && motifs.length > 0 ? 'border-b border-alora-border' : ''
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-label={`Rincian motif ${spk.spkCode}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSpk(spk.id);
                        }}
                        className="mt-0.5 rounded-md border border-alora-border bg-white p-1 text-[#334155] transition-colors hover:border-alora-navy hover:text-alora-navy"
                      >
                        <ChevronDown className="alora-chevron h-3.5 w-3.5" data-open={isOpen} />
                      </button>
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
                          <span className="font-mono text-xs font-bold tabular-nums text-alora-navy">{spk.spkCode}</span>
                          {spk.isUrgent ? <StatusBadge label="Urgent" tone="danger" size="sm" /> : null}
                          {showWh ? <StatusBadge label={resolveSpkWarehouseCode(spk.warehouseId, warehouses)} tone="neutral" size="sm" /> : null}
                          <StatusBadge label={badge.label} tone={badge.tone} />
                          {pausedBadge && <StatusBadge label={pausedBadge} tone="warning" />}
                          {spk.titikKancing > 0 && (
                            <StatusBadge label={`${spk.titikKancing} Titik`} tone="gold" />
                          )}
                        </div>
                        <div className="mt-0.5 font-semibold text-[#14171A]">
                          {model ? <><span className="font-mono">{model.modelCode}</span> — {model.modelName}</> : spk.modelId}
                          <span className="ml-2 font-normal tabular-nums text-[#334155]">({motifs.length} motif)</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-bold tabular-nums text-[#14171A]">
                    {totals.rollsScannedOut} / {totals.targetRolls} Roll
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {totals.yardsReturned > 0 ? (
                      <span className="font-bold text-alora-danger">{formatQty(totals.yardsReturned, 'yd')}</span>
                    ) : (
                      <span className="text-[#526071]">0 yd</span>
                    )}
                  </td>
                  <td className={`px-3 py-3 text-right tabular-nums ${spkActiveNumClass(totals.cutPcs)}`}>
                    {totals.cutPcs} Pcs
                  </td>
                  <td className={`px-3 py-3 text-right tabular-nums ${spkActiveNumClass(totals.sewnAssignedNet)}`}>
                    {totals.sewnAssignedNet} Pcs
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {spk.titikKancing > 0 ? (
                      <span className={spkActiveNumClass(totals.buttonedPcs)}>{totals.buttonedPcs} Pcs</span>
                    ) : (
                      <span className="text-[#526071]">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    <div>
                      <span className={totals.passedGradeA > 0 ? 'font-bold text-alora-success' : 'text-[#526071]'}>
                        {totals.passedGradeA}
                      </span>
                      <span className="text-[#526071]"> / </span>
                      <span className={totals.reworkTotal > 0 ? 'font-semibold text-alora-warning-ink' : 'text-[#526071]'}>
                        {totals.reworkTotal}
                      </span>
                      <span className="text-[#526071]"> / </span>
                      <span className={totals.gradeBTotal > 0 ? 'font-semibold text-alora-danger' : 'text-[#526071]'}>
                        {totals.gradeBTotal}
                      </span>
                    </div>
                    {totals.rejectTotal > 0 && (
                      <div className="mt-0.5 text-xs font-semibold text-alora-danger">
                        Reject: {totals.rejectTotal}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right">
                    <div className="font-bold tabular-nums text-alora-navy">
                      {totals.steamedPcs} Uap • {totals.fgScannedInA + totals.fgScannedInB} Jadi
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-alora-border-strong">
                        <div style={{ width: `${pct}%` }} className="h-full bg-alora-navy" />
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-[#334155]">{pct}%</span>
                    </div>
                  </td>
                </tr>

                {isOpen &&
                  motifs.map((m) => {
                    const fgTotal = m.fgScannedInA + m.fgScannedInB;
                    return (
                      <tr key={m.spkMotif.id} className="bg-white transition-colors hover:bg-alora-linen/60">
                        <td className="py-2.5 pr-3 pl-8">
                          <div className="flex items-center gap-2.5 border-l-2 border-alora-gold/80 pl-3">
                            <EntityThumbnail src={m.motifPhotoUrl} alt={m.motifLabel} fallbackCode={m.motifCode} size="xs" />
                            <div className="min-w-0">
                              <div className="break-words leading-snug font-medium text-[#14171A]">
                                {m.motifLabel}
                                {m.spkMotif.droppedAt ? <StatusBadge label="Dibatalkan (Retur Penuh)" tone="neutral" size="sm" className="ml-1.5" /> : null}
                              </div>
                              <div className="text-xs tabular-nums text-[#334155]">
                                <span className="font-mono">{m.motifCode}</span>
                                {m.sizeSummary ? ` • [${m.sizeSummary}]` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#334155]">
                          <span className={spkActiveNumClass(m.rollsScannedOut)}>{m.rollsScannedOut}</span>/{m.targetRolls}{' '}
                          <span className="text-xs text-[#526071]">({formatQty(m.yardsIssuedGross, 'yd')})</span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {m.yardsReturned > 0 ? (
                            <span className="rounded bg-alora-danger-soft px-1.5 py-0.5 font-semibold text-alora-danger">
                              {formatQty(m.yardsReturned, 'yd')}
                            </span>
                          ) : (
                            <span className="text-[#526071]">0</span>
                          )}
                        </td>
                        <td className={`px-3 py-2.5 text-right tabular-nums ${spkActiveNumClass(m.cutPcs)}`}>
                          {m.cutPcs}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#334155]">
                          <span className={spkActiveNumClass(m.sewnAssignedNet)}>{m.sewnAssignedNet}</span>/{m.cutPcs}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#334155]">
                          {spk.titikKancing > 0 ? (
                            <span className={spkActiveNumClass(m.buttonedPcs)}>
                              {m.buttonedPcs} <span className="font-normal text-[#526071]">({m.buttonedPcs * spk.titikKancing} Titik)</span>
                            </span>
                          ) : (
                            <span className="text-[#526071]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <div>
                            <span className={m.passedGradeA > 0 ? 'font-bold text-alora-success' : 'text-[#526071]'}>{m.passedGradeA}</span>
                            <span className="text-[#526071]"> / </span>
                            <span className={m.reworkTotal > 0 ? 'font-semibold text-alora-warning-ink' : 'text-[#526071]'}>{m.reworkTotal}</span>
                            <span className="text-[#526071]"> / </span>
                            <span className={m.gradeBTotal > 0 ? 'font-semibold text-alora-danger' : 'text-[#526071]'}>{m.gradeBTotal}</span>
                          </div>
                          {m.rejectTotal > 0 && (
                            <div className="mt-0.5 text-xs font-semibold text-alora-danger">
                              Reject: {m.rejectTotal}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#334155]">
                          <span className={spkActiveNumClass(m.steamedPcs)}>{m.steamedPcs}</span> Uap • Jadi{' '}
                          <span className={spkActiveNumClass(fgTotal)}>{fgTotal}</span>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>

            {(spk.status === 'ditunda_kain_cacat' || Boolean(resolvedResumeIds[spk.id])) && (
              <div className="border-t border-alora-border bg-white p-3">
                <SpkPausedBanner
                  spk={spk}
                  canWriteSpk={canWriteSpk}
                  onResumePausedSpk={onResumePausedSpk}
                  onFeedback={onFeedback}
                  afterServerConfirm={resolvedAfterConfirm}
                  onActiveDialogChange={resolvedOnResumeChange}
                />
              </div>
            )}

            {spk.status === 'cancelled' && spk.cancelReason && (
              <div className="border-t border-alora-danger-border bg-alora-danger-soft px-4 py-2 text-xs text-alora-danger-ink">
                <strong className="font-semibold">Alasan Batal:</strong> {spk.cancelReason}
              </div>
            )}

            {isOpen && guardDataset && fabricMotifs && ((canWriteSpk && spk.status !== 'completed' && spk.status !== 'cancelled') || Boolean(resolvedEditIds[spk.id])) && (
              <div className="border-t border-alora-border bg-white p-3">
                <SpkMotifEditControls
                  spk={spk}
                  motifs={motifs}
                  fabricMotifs={fabricMotifs}
                  guardDataset={guardDataset}
                  canWriteSpk={canWriteSpk}
                  onAddMotifToSpk={onAddMotifToSpk}
                  onUpdateSpkMotifTargetRolls={onUpdateSpkMotifTargetRolls}
                  onRemoveMotifFromSpk={onRemoveMotifFromSpk}
                  onDropReturnedSpkMotif={onDropReturnedSpkMotif}
                  onCancelSpk={onCancelSpk}
                  onFeedback={onFeedback}
                  afterServerConfirm={resolvedAfterConfirm}
                  onActiveDialogChange={resolvedOnEditChange}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  </div>
  );
};
