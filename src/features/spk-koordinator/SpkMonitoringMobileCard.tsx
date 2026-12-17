import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { SpkCancelEligibilityDataset } from '../../domain/spkMotifEditGuards';
import type { AfterServerConfirmFn } from '../../hooks/useConfirmedMutation';
import type { ResumePausedSpkPayload } from '../../store/storeTypes';
import type { ActionResult, FabricMotif, ProductionSpk, WarehouseSite } from '../../types';
import { formatDateWib, formatQty, formatSpkPausedDaysBadge } from '../../utils/formatters';
import { EntityThumbnail, StatusBadge } from '../../components/shared';
import type { OnSpkActiveDialogChange } from './spkActiveDialogState';
import { resolveSpkWarehouseCode } from './spkCreateWarehouseHelper';
import type { SpkAggregateRow } from './spkMetricsHelper';
import { SPK_MONITORING_STATUS_BADGE, SPK_MONITORING_STATUS_BORDER, spkActiveNumClass } from './SpkMonitoringDesktopCards';
import { SpkMotifEditControls, type SpkMotifEditHandlers } from './SpkMotifEditControls';
import { SpkPausedBanner } from './SpkPausedBanner';

export interface SpkMonitoringMobileCardProps extends SpkMotifEditHandlers {
  row: SpkAggregateRow;
  isOpen: boolean;
  onToggle: () => void;
  showWh: boolean;
  warehouses?: readonly WarehouseSite[];
  canWriteSpk: boolean;
  fabricMotifs: FabricMotif[];
  guardDataset: SpkCancelEligibilityDataset;
  onResumePausedSpk?: (payload: ResumePausedSpkPayload) => ActionResult<ProductionSpk>;
  afterServerConfirm?: AfterServerConfirmFn;
  resumeDialogActive: boolean;
  editDialogActive: boolean;
  onResumeDialogChange: OnSpkActiveDialogChange;
  onEditDialogChange: OnSpkActiveDialogChange;
}

export const SpkMonitoringMobileCard: React.FC<SpkMonitoringMobileCardProps> = (props) => {
  const { row, isOpen, onToggle, showWh, warehouses, canWriteSpk, guardDataset, afterServerConfirm } = props;
  const { spk, model, motifs, totals } = row;
  const badge = SPK_MONITORING_STATUS_BADGE[spk.status];
  const pausedBadge = spk.status === 'ditunda_kain_cacat' ? formatSpkPausedDaysBadge(spk.pausedAt) : null;
  const pct =
    totals.cutPcs > 0
      ? Math.min(100, Math.round(((totals.passedGradeA + totals.gradeBTotal + totals.rejectTotal) / totals.cutPcs) * 100))
      : 0;

  return (
  <div
    data-spk-card={spk.spkCode}
    className={`space-y-3 overflow-hidden rounded-2xl border border-alora-border-strong border-l-4 ${SPK_MONITORING_STATUS_BORDER[spk.status]} bg-white p-2.5 shadow-sm sm:p-3.5`}
  >
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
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
            {spk.isUrgent ? <StatusBadge label="Urgent" tone="danger" size="sm" /> : null}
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

    {(spk.status === 'ditunda_kain_cacat' || props.resumeDialogActive) && (
      <SpkPausedBanner
        spk={spk}
        canWriteSpk={canWriteSpk}
        onResumePausedSpk={props.onResumePausedSpk}
        onFeedback={props.onFeedback}
        afterServerConfirm={afterServerConfirm}
        onActiveDialogChange={props.onResumeDialogChange}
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
            <div className="flex flex-wrap items-start justify-between gap-1.5">
              <div className="flex min-w-0 items-start gap-2">
                <EntityThumbnail src={m.motifPhotoUrl} alt={m.motifLabel} fallbackCode={m.motifCode} size="xs" />
                <div className="min-w-0">
                  <div className="min-w-0 break-words leading-snug font-semibold text-[#14171A]">{m.motifLabel}</div>
                  {m.spkMotif.droppedAt ? (
                    <div className="mt-1">
                      <StatusBadge label="Dibatalkan (Retur Penuh)" tone="neutral" size="sm" />
                    </div>
                  ) : null}
                </div>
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
        {((canWriteSpk && spk.status !== 'completed' && spk.status !== 'cancelled') || props.editDialogActive) && (
          <SpkMotifEditControls
            spk={spk}
            motifs={motifs}
            fabricMotifs={props.fabricMotifs}
            guardDataset={guardDataset}
            canWriteSpk={canWriteSpk}
            onAddMotifToSpk={props.onAddMotifToSpk}
            onUpdateSpkMotifTargetRolls={props.onUpdateSpkMotifTargetRolls}
            onRemoveMotifFromSpk={props.onRemoveMotifFromSpk}
            onDropReturnedSpkMotif={props.onDropReturnedSpkMotif}
            onCancelSpk={props.onCancelSpk}
            onFeedback={props.onFeedback}
            afterServerConfirm={afterServerConfirm}
            onActiveDialogChange={props.onEditDialogChange}
          />
        )}
      </div>
    )}
  </div>
  );
};
