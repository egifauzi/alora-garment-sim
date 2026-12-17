import {
  computeSpkActiveWipPcs,
  computeSpkTotalRejectPcs,
  isRollUsableForSpk,
} from '../../domain/spkRollAndQuarantineMetrics';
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
  SteamEntry,
} from '../../types';
import { formatGarmentSizeDisplay } from '../../utils/sizeBreakdownFormatters';

export interface MotifMetrics {
  spkMotif: SpkMotifItem;
  motifCode: string;
  motifLabel: string;
  motifPhotoUrl: string;
  targetRolls: number;
  rollsScannedOut: number;
  yardsIssuedGross: number;
  yardsReturned: number;
  cutPcs: number;
  sizeSummary: string;
  sewnAssignedNet: number;
  buttonedPcs: number;
  passedGradeA: number;
  reworkTotal: number;
  gradeBTotal: number;
  rejectTotal: number;
  steamedPcs: number;
  fgScannedInA: number;
  fgScannedInB: number;
}

export interface SpkAggregateRow {
  spk: ProductionSpk;
  model?: MasterModel;
  motifs: MotifMetrics[];
  totals: {
    targetRolls: number;
    rollsScannedOut: number;
    yardsReturned: number;
    cutPcs: number;
    sewnAssignedNet: number;
    buttonedPcs: number;
    passedGradeA: number;
    reworkTotal: number;
    gradeBTotal: number;
    rejectTotal: number;
    wipOnFloor: number;
    steamedPcs: number;
    fgScannedInA: number;
    fgScannedInB: number;
  };
}

export function buildSpkMonitoringRows(params: {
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
}): SpkAggregateRow[] {
  const {
    spks,
    spkMotifs,
    models,
    fabricMotifs,
    fabricRolls,
    sewingAssignments,
    buttoningAssignments,
    qcInspections,
    steamEntries,
    fgBatches,
  } = params;

  return spks.map((spk) => {
    const model = models.find((m) => m.id === spk.modelId);
    const motifs = spkMotifs
      .filter((sm) => sm.spkId === spk.id)
      .map((sm): MotifMetrics => {
        const mtf = fabricMotifs.find((f) => f.id === sm.motifId);
        const allRollsForMotif = fabricRolls.filter(
          (r) => r.spkId === spk.id && r.motifId === sm.motifId
        );
        const usableRollsForMotif = allRollsForMotif.filter(isRollUsableForSpk);
        const yardsIssuedGross = usableRollsForMotif.reduce((s, r) => s + r.yardInitial, 0);
        const yardsReturned = allRollsForMotif.reduce((s, r) => s + r.yardReturned, 0);

        const sewnAssignedNet = sewingAssignments
          .filter((sa) => sa.spkMotifId === sm.id)
          .reduce((s, sa) => s + Math.max(0, sa.assignedPcs - sa.returnedUnsewnPcs), 0);

        const buttonedPcs = buttoningAssignments
          .filter((ba) => ba.spkMotifId === sm.id)
          .reduce((s, ba) => s + ba.qtyPcs, 0);

        const qcs = qcInspections.filter((qc) => qc.spkMotifId === sm.id);
        const passedGradeA = qcs.reduce((s, x) => s + x.passedGradeAPcs, 0);
        const reworkTotal = qcs.reduce((s, x) => s + x.reworkSeamPcs + x.reworkPanelPcs, 0);
        const gradeBTotal = qcs.reduce((s, x) => s + x.gradeBKainPcs + x.gradeBJahitPcs, 0);
        const rejectTotal = qcs.reduce((s, x) => s + Math.max(0, x.rejectTailorPcs ?? 0), 0);

        const steamedPcs = steamEntries
          .filter((st) => st.spkMotifId === sm.id)
          .reduce((s, st) => s + st.steamedGradeAPcs, 0);

        const batches = fgBatches.filter(
          (b) => b.spkMotifId === sm.id && b.status !== 'pending_scan_in'
        );
        const fgScannedInA = batches
          .filter((b) => b.grade === 'A')
          .reduce((s, b) => s + b.inStockPcs + b.shippedPcs, 0);
        const fgScannedInB = batches
          .filter((b) => b.grade === 'B')
          .reduce((s, b) => s + b.inStockPcs + b.shippedPcs, 0);

        const sizeParts = (['ALL', 'S', 'M', 'L', 'XL'] as const)
          .filter((sz) => (sm.sizeCutBreakdown[sz] ?? 0) > 0)
          .map((sz) => `${formatGarmentSizeDisplay(sz)}:${sm.sizeCutBreakdown[sz]}`);

        return {
          spkMotif: sm,
          motifCode: mtf?.motifCode ?? sm.motifId,
          motifLabel: mtf ? `${mtf.motifName} (${mtf.colorVariant})` : sm.motifId,
          motifPhotoUrl: mtf?.photoUrl ?? '',
          targetRolls: sm.targetRolls,
          rollsScannedOut: usableRollsForMotif.length,
          yardsIssuedGross,
          yardsReturned,
          cutPcs: sm.totalCutPcs,
          sizeSummary: sizeParts.join(' '),
          sewnAssignedNet,
          buttonedPcs,
          passedGradeA,
          reworkTotal,
          gradeBTotal,
          rejectTotal,
          steamedPcs,
          fgScannedInA,
          fgScannedInB,
        };
      });

    const sum = (fn: (m: MotifMetrics) => number) =>
      motifs.reduce((acc, item) => acc + fn(item), 0);
    const cutPcs = sum((m) => m.cutPcs);
    const passedGradeA = sum((m) => m.passedGradeA);
    const gradeBTotal = sum((m) => m.gradeBTotal);
    const rejectTotal = computeSpkTotalRejectPcs(spk.id, qcInspections);
    const wipOnFloor = computeSpkActiveWipPcs(cutPcs, passedGradeA, gradeBTotal, rejectTotal);

    return {
      spk,
      model,
      motifs,
      totals: {
        targetRolls: sum((m) => m.targetRolls),
        rollsScannedOut: sum((m) => m.rollsScannedOut),
        yardsReturned: sum((m) => m.yardsReturned),
        cutPcs,
        sewnAssignedNet: sum((m) => m.sewnAssignedNet),
        buttonedPcs: sum((m) => m.buttonedPcs),
        passedGradeA,
        reworkTotal: sum((m) => m.reworkTotal),
        gradeBTotal,
        rejectTotal,
        wipOnFloor,
        steamedPcs: sum((m) => m.steamedPcs),
        fgScannedInA: sum((m) => m.fgScannedInA),
        fgScannedInB: sum((m) => m.fgScannedInB),
      },
    };
  });
}
