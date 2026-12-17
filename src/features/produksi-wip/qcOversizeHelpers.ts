import { formatSizeCountsCompact, GARMENT_SIZE_ORDER } from '../../domain/qcSizeAndReworkEngine';
import type { AssignmentQcRemainingSummary } from '../../domain/sewingSizeQuotaHelper';
import type { GarmentSize, QcSizeMatrix } from '../../types';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';

export function computeQcOversizeWarnings(
  activeSizes: readonly GarmentSize[],
  matrix: QcSizeMatrix,
  tailorRemainingBySize?: Partial<Record<GarmentSize, number>>,
): string[] {
  if (!tailorRemainingBySize) return [];
  const warnings: string[] = [];
  for (const sz of activeSizes) {
    const cell = matrix[sz];
    if (!cell) continue;
    const used = cell.gradeA + cell.gradeB + cell.rework + cell.reject;
    const remaining = tailorRemainingBySize[sz] ?? 0;
    if (used > remaining) {
      const label = formatGarmentSizeDisplay(sz);
      warnings.push(
        `${label}: ${used} pcs melebihi jatah ${remaining} pcs (+${used - remaining} pcs). Tetap dapat disimpan selama total tidak melebihi sisa garapan.`,
      );
    }
  }
  return warnings;
}

export function formatAssignmentQcRemainingLabel(
  summary: AssignmentQcRemainingSummary,
): string {
  if (!summary.hasTypedBreakdown || summary.totalRemaining <= 0) return '';
  if (!summary.hasReconciliationDrift) {
    return formatSizeCountsCompact(summary.remainingBySize);
  }
  const parts: string[] = [];
  for (const sz of GARMENT_SIZE_ORDER) {
    const over = summary.overshootBySize[sz] ?? 0;
    const rem = summary.remainingBySize[sz] ?? 0;
    const label = formatGarmentSizeDisplay(sz);
    if (over > 0) {
      parts.push(`${label}: 0 (+${over} lebih)`);
    } else if (rem > 0) {
      parts.push(`${label}: maks ${rem}`);
    }
  }
  if (parts.length === 0) return '';
  return `${parts.join(' • ')} (total sisa ${summary.totalRemaining} Pcs)`;
}
