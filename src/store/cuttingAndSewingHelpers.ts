import { hasUsableRollForSpk } from '../domain/spkStatusDerivation';
import type {
  ActionResult,
  FabricRoll,
  ProductionSpk,
  SizeCutBreakdown,
  SpkMotifItem,
} from '../types';
import {
  hasMixedAllAndSizedBreakdown,
  hasSizedBreakdownValues,
  isAllSizeOnlyBreakdown,
} from '../utils/sizeBreakdownFormatters';
import type { AloraDataset } from './storeTypes';

export function validateCuttingModeAndZeroRevert(params: {
  state: AloraDataset;
  sm: SpkMotifItem;
  sanitizedBreakdown: SizeCutBreakdown;
  totalCut: number;
  permakMeters: number;
  alreadyAssigned: number;
}): ActionResult<{ revertRollsToIssued: boolean }> {
  const { state, sm, sanitizedBreakdown, totalCut, permakMeters, alreadyAssigned } = params;
  if (hasMixedAllAndSizedBreakdown(sanitizedBreakdown)) {
    return {
      ok: false,
      message:
        'Tidak boleh mencampur All Size (1 ukuran) dengan seri S–XL pada motif yang sama. Pilih salah satu mode ukuran.',
    };
  }
  const prevAll = isAllSizeOnlyBreakdown(sm.sizeCutBreakdown);
  const prevSized = hasSizedBreakdownValues(sm.sizeCutBreakdown);
  const nextAll = isAllSizeOnlyBreakdown(sanitizedBreakdown);
  const nextSized = hasSizedBreakdownValues(sanitizedBreakdown);
  if (alreadyAssigned > 0 && ((prevAll && nextSized) || (prevSized && nextAll))) {
    return {
      ok: false,
      message: `Mode ukuran motif tidak dapat diubah karena sudah ada ${alreadyAssigned} Pcs garapan jahit aktif. Kosongkan atau sesuaikan garapan jahit terlebih dahulu.`,
    };
  }
  if (totalCut === 0 && sm.totalCutPcs > 0) {
    const hasDownstream =
      state.sewingAssignments.some((sa) => sa.spkMotifId === sm.id) ||
      state.buttoningAssignments.some((ba) => ba.spkMotifId === sm.id) ||
      state.qcInspections.some((q) => q.spkMotifId === sm.id) ||
      state.qcInProcessLogs.some((q) => q.spkMotifId === sm.id) ||
      state.steamEntries.some((st) => st.spkMotifId === sm.id) ||
      state.fgBatches.some((b) => b.spkMotifId === sm.id) ||
      permakMeters > 0 ||
      state.remnantPermakTxs.some((tx) => tx.spkId === sm.spkId && tx.motifId === sm.motifId) ||
      state.wasteLogs.some((w) => w.spkId === sm.spkId);
    if (hasDownstream) {
      return {
        ok: false,
        message:
          'Hasil potong tidak dapat dikembalikan ke 0 Pcs karena sudah ada catatan garapan jahit, QC, Cadangan Permak, atau Waste/Majun pada motif/SPK ini.',
      };
    }
    return { ok: true, message: 'OK', data: { revertRollsToIssued: true } };
  }
  return { ok: true, message: 'OK', data: { revertRollsToIssued: false } };
}

export function buildUpdatedCuttingEntities(params: {
  state: AloraDataset;
  sm: SpkMotifItem;
  spk: ProductionSpk;
  sanitizedBreakdown: SizeCutBreakdown;
  totalCut: number;
  revertRollsToIssued: boolean;
  now: string;
}): {
  nextSpkMotifs: SpkMotifItem[];
  nextRolls: FabricRoll[];
  nextSpks: ProductionSpk[];
} {
  const { state, sm, spk, sanitizedBreakdown, totalCut, revertRollsToIssued, now } = params;
  const nextSpkMotifs = state.spkMotifs.map((item) => {
    if (item.id !== sm.id) return item;
    const updated: SpkMotifItem = {
      ...item,
      sizeCutBreakdown: sanitizedBreakdown,
      totalCutPcs: totalCut,
      ...(totalCut > 0 ? { cuttingCompletedAt: now } : {}),
    };
    if (revertRollsToIssued) {
      delete updated.cuttingCompletedAt;
    }
    return updated;
  });
  const nextRolls = state.fabricRolls.map((r) => {
    if (r.spkId !== sm.spkId || r.motifId !== sm.motifId) return r;
    if (totalCut > 0 && r.status === 'issued_to_cutting') {
      return { ...r, status: 'consumed_in_spk' as const };
    }
    if (revertRollsToIssued && r.status === 'consumed_in_spk') {
      return { ...r, status: 'issued_to_cutting' as const };
    }
    return r;
  });
  let nextSpks = state.spks;
  if (revertRollsToIssued && spk.status === 'in_progress') {
    const spkStillHasCut = nextSpkMotifs.some((m) => m.spkId === spk.id && m.totalCutPcs > 0);
    if (!spkStillHasCut) {
      const revertedStatus = hasUsableRollForSpk(spk.id, nextRolls) ? 'cutting' : 'planned';
      nextSpks = state.spks.map((s) =>
        s.id === spk.id ? { ...s, status: revertedStatus, updatedAt: now } : s,
      );
    }
  }
  return { nextSpkMotifs, nextRolls, nextSpks };
}
