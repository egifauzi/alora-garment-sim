import { validateQcInspectionInput } from '../../domain/quotaGuards';
import {
  formatSizeCountsCompact,
  GARMENT_SIZE_ORDER,
  type OpenReworkQueueItem,
  type QcSizeMatrixSummary,
} from '../../domain/qcSizeAndReworkEngine';
import type { RecordQcInspectionPayload } from '../../store/storeTypes';
import type {
  ButtoningAssignment,
  FgTrackingMode,
  GarmentSize,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInspection,
  QcSizeMatrix,
  RemnantPermakStock,
  SewingAssignment,
  SpkMotifItem,
} from '../../types';
import { formatQty } from '../../utils/formatters';
import type { EffectiveGradeBDraftCounts, FinalQcDraft } from './qcGradeBDraftHelpers';

export function computeResolvesReworkBySize(
  activeReworkItem: OpenReworkQueueItem | null,
  sizeMatrix: QcSizeMatrix,
  totalFinalized: number,
): Partial<Record<GarmentSize, number>> | undefined {
  if (!activeReworkItem || totalFinalized <= 0) return undefined;
  const out: Partial<Record<GarmentSize, number>> = {};
  let allocated = 0;
  let openBySizeSum = 0;
  for (const sz of GARMENT_SIZE_ORDER) {
    const fin = sizeMatrix[sz].gradeA + sizeMatrix[sz].gradeB + sizeMatrix[sz].reject;
    const openSz = Math.max(0, activeReworkItem.openReworkBySize[sz] ?? 0);
    openBySizeSum += openSz;
    if (openSz > 0 && fin > 0) {
      const take = Math.min(openSz, fin, Math.max(0, activeReworkItem.openReworkPcs - allocated));
      if (take > 0) {
        out[sz] = take;
        allocated += take;
      }
    }
  }
  const untypedOpenSlack = Math.max(0, activeReworkItem.openReworkPcs - openBySizeSum);
  let rem = Math.max(
    0,
    Math.min(untypedOpenSlack, activeReworkItem.openReworkPcs - allocated, totalFinalized - allocated),
  );
  for (const sz of GARMENT_SIZE_ORDER) {
    if (rem <= 0) break;
    const spare = Math.max(0, sizeMatrix[sz].gradeA + sizeMatrix[sz].gradeB + sizeMatrix[sz].reject - (out[sz] ?? 0));
    if (spare > 0) {
      const take = Math.min(rem, spare);
      out[sz] = (out[sz] ?? 0) + take;
      rem -= take;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function buildMatrixQcConfirmDetails(params: {
  summary: QcSizeMatrixSummary;
  permakMetersUsed: number;
  fgTrackingMode: FgTrackingMode;
  fgRackLocation: string;
  gradeBRackLocation: string;
  rejectStorageLocation: string;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
  gradeBReasonLabel?: string;
}): Array<{ label: string; value: string }> {
  const {
    summary, permakMetersUsed, fgTrackingMode, fgRackLocation,
    gradeBRackLocation, rejectStorageLocation, resolvesReworkBySize, gradeBReasonLabel,
  } = params;
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Lolos Grade A', value: summary.totalGradeA > 0 ? `${summary.totalGradeA} Pcs (${formatSizeCountsCompact(summary.gradeABySize)})` : '0 Pcs' },
  ];
  if (summary.totalGradeB > 0) {
    rows.push({
      label: 'Grade B',
      value: `${summary.totalGradeB} Pcs (${formatSizeCountsCompact(summary.gradeBBySize)})${gradeBReasonLabel ? ` • ${gradeBReasonLabel}` : ''}`,
    });
  }
  if (summary.totalRework > 0) {
    rows.push({ label: 'Rework ke Penjahit', value: `${summary.totalRework} Pcs (${formatSizeCountsCompact(summary.reworkBySize)})${permakMetersUsed > 0 ? ` • Permak ${formatQty(permakMetersUsed, 'm')}` : ''}` });
  }
  if (summary.totalReject > 0) {
    rows.push({ label: 'Reject (Area Reject Fisik)', value: `${summary.totalReject} Pcs (${formatSizeCountsCompact(summary.rejectBySize)}) • ${rejectStorageLocation.trim().toUpperCase() || 'BP-REJECT-01'}` });
  }
  if (summary.totalGradeA + summary.totalGradeB > 0) {
    const rackA = fgRackLocation.trim().toUpperCase() || 'BP-FG-A1';
    const rackB = gradeBRackLocation.trim().toUpperCase() || 'BP-FG-GRADE-B';
    rows.push({ label: 'Label QR Barang Jadi', value: `${fgTrackingMode === 'per_pcs' ? 'Per-Pcs Polybag' : 'Per-Batch per Ukuran'} • Rak A: ${rackA}${summary.totalGradeB > 0 ? ` / Rak B: ${rackB}` : ''}` });
  }
  if (resolvesReworkBySize) rows.push({ label: 'Menyelesaikan Rework', value: formatSizeCountsCompact(resolvesReworkBySize) });
  return rows;
}

export function evaluateMatrixQcValidation(params: {
  activeSa?: SewingAssignment;
  activeSm?: SpkMotifItem;
  activeSpk?: ProductionSpk;
  summary: QcSizeMatrixSummary;
  draft: FinalQcDraft;
  effGradeB: EffectiveGradeBDraftCounts;
  permakBalanceMeters: number;
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  pieceRateLedger?: PieceRateLedgerRow[];
  remnantPermakStocks: RemnantPermakStock[];
  resolvesReworkPcs?: number;
}): { ok: boolean; message: string } | null {
  const { activeSa, activeSm, activeSpk, summary, draft, effGradeB, permakBalanceMeters } = params;
  if (!activeSa || !activeSm || !activeSpk) return null;
  if (summary.totalGradeB > 0 && effGradeB.totalGradeB !== summary.totalGradeB) {
    return {
      ok: false,
      message: effGradeB.totalGradeB === 0
        ? 'Pilih alasan Grade B terlebih dahulu.'
        : `Rincian alasan Grade B (${effGradeB.totalGradeB} Pcs) harus sama dengan total Grade B (${summary.totalGradeB} Pcs).`,
    };
  }
  if (summary.totalGradeB > 0 && effGradeB.lainnyaPcs > 0 && !(draft.gradeBCustomReasonLabel?.trim())) {
    return { ok: false, message: 'Tulis alasan Grade B custom terlebih dahulu.' };
  }
  const effectivePermakMeters = summary.totalRework > 0 ? draft.permakMetersUsed : 0;
  if (summary.totalRework > 0 && effectivePermakMeters > permakBalanceMeters + 1e-6) {
    return { ok: false, message: `Pemakaian kain permak melebihi saldo (${formatQty(permakBalanceMeters, 'm')}).` };
  }
  return validateQcInspectionInput({
    assignment: activeSa,
    motifId: activeSm.motifId,
    titikKancing: activeSpk.titikKancing,
    buttoningAssignments: params.buttoningAssignments,
    qcInspections: params.qcInspections,
    pieceRateLedger: params.pieceRateLedger,
    remnantStocks: params.remnantPermakStocks,
    passedGradeAPcs: summary.totalGradeA,
    reworkSeamPcs: summary.totalRework > 0 && effectivePermakMeters <= 0 ? summary.totalRework : 0,
    reworkPanelPcs: summary.totalRework > 0 && effectivePermakMeters > 0 ? summary.totalRework : 0,
    permakMetersUsed: effectivePermakMeters,
    gradeBKainPcs: summary.totalGradeB === 0 ? 0 : effGradeB.gradeBKainPcs,
    gradeBJahitPcs: summary.totalGradeB === 0 ? 0 : effGradeB.gradeBJahitPcs,
    rejectTailorPcs: summary.totalReject,
    resolvesReworkPcs: params.resolvesReworkPcs ?? 0,
    isPerSizeMode: true,
  });
}

export function buildRecordQcMatrixPayload(params: {
  sewingAssignmentId: string;
  buttoningAssignmentId?: string;
  draft: FinalQcDraft;
  effGradeB: EffectiveGradeBDraftCounts;
  summary: QcSizeMatrixSummary;
  sizeMatrix: QcSizeMatrix;
  resolvesReworkBySize?: Partial<Record<GarmentSize, number>>;
  evidencePhotos: string[];
  fgTrackingMode: FgTrackingMode;
  fgRackLocation: string;
  gradeBRackLocation: string;
  rejectStorageLocation: string;
  idempotencyKey: string;
  oversizeReason?: string;
}): RecordQcInspectionPayload {
  const { draft, effGradeB, summary } = params;
  const effectivePermakMeters = summary.totalRework > 0 ? draft.permakMetersUsed : 0;
  const hasGradeB = summary.totalGradeB > 0;
  const hasCustom = hasGradeB && effGradeB.lainnyaPcs > 0;
  const evidenceRequired = hasGradeB || summary.totalRework > 0 || summary.totalReject > 0;
  const cleanOversizeReason = params.oversizeReason?.trim() ?? '';
  const mergedNotes =
    [draft.notes.trim(), cleanOversizeReason ? `Alasan selisih ukuran: ${cleanOversizeReason}` : '']
      .filter(Boolean)
      .join(' — ') || undefined;
  return {
    sewingAssignmentId: params.sewingAssignmentId,
    buttoningAssignmentId: params.buttoningAssignmentId,
    passedGradeAPcs: summary.totalGradeA,
    reworkSeamPcs: summary.totalRework > 0 && effectivePermakMeters <= 0 ? summary.totalRework : 0,
    reworkPanelPcs: summary.totalRework > 0 && effectivePermakMeters > 0 ? summary.totalRework : 0,
    permakMetersUsed: effectivePermakMeters,
    gradeBKainPcs: hasGradeB ? effGradeB.gradeBKainPcs : 0,
    gradeBJahitPcs: hasGradeB ? effGradeB.gradeBJahitPcs : 0,
    ...(hasGradeB
      ? {
          gradeBReason: effGradeB.primaryReason,
          gradeBReasonBreakdown: effGradeB.breakdown,
          gradeBReasonNote: draft.gradeBReasonNote.trim() || undefined,
          ...(hasCustom
            ? {
                gradeBCustomReasonLabel: draft.gradeBCustomReasonLabel?.trim() || undefined,
                gradeBCustomIsTailorFault: draft.gradeBCustomIsTailorFault === true,
              }
            : {}),
        }
      : {}),
    ...(summary.totalReject > 0
      ? {
          rejectTailorPcs: summary.totalReject,
          rejectReasonNote: draft.rejectReasonNote.trim() || undefined,
          rejectStorageLocation: params.rejectStorageLocation.trim().toUpperCase() || 'BP-REJECT-01',
        }
      : {}),
    sizeMatrix: params.sizeMatrix,
    ...(params.resolvesReworkBySize ? { resolvesReworkBySize: params.resolvesReworkBySize } : {}),
    ...(evidenceRequired && params.evidencePhotos.length > 0 ? { evidencePhotos: params.evidencePhotos } : {}),
    fgTrackingMode: params.fgTrackingMode,
    fgRackLocation: params.fgRackLocation.trim().toUpperCase() || 'BP-FG-A1',
    gradeBRackLocation: params.gradeBRackLocation.trim().toUpperCase() || 'BP-FG-GRADE-B',
    autoCreateFgBatches: true,
    idempotencyKey: params.idempotencyKey,
    notes: mergedNotes,
  };
}
