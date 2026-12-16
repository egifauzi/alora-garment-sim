import type { FabricMotif, FabricRoll, RepeatOrderResolution } from '../types';

function pad2(num: number): string {
  return String(num).padStart(2, '0');
}

/**
 * Repeat-Order Motif Rule (Pak Salas & Pak Amin):
 * - Matches active motifs by (fabricTypeId?, motifName, colorVariant?).
 * - Active warehouse stock (in_stock + pending_scan_in + in_transit_warehouse) === 0 -> force NEW motif code & R01..Rn.
 * - Active warehouse stock > 0 -> continue existing motif code & MAX(rollNumber)+1..Rn
 *   UNLESS forceNewLot ("Pisahkan Kode Lot Baru / Beda Celupan") is checked.
 */
export function resolveRepeatOrderMotif(params: {
  motifName: string;
  fabricTypeCode: string;
  fabricTypeId?: string;
  colorVariant?: string;
  incomingRollCount: number;
  existingMotifs: FabricMotif[];
  existingRolls: FabricRoll[];
  forceNewLot?: boolean;
}): RepeatOrderResolution {
  const count = Math.max(1, Math.floor(params.incomingRollCount));
  const cleanName = params.motifName.trim().toLowerCase();
  const cleanColor = (params.colorVariant?.trim() || 'Standar').toLowerCase();

  const matching = params.existingMotifs.filter(
    (m) =>
      m.isActive &&
      m.motifName.trim().toLowerCase() === cleanName &&
      (params.fabricTypeId ? m.fabricTypeId === params.fabricTypeId : true) &&
      (params.colorVariant !== undefined
        ? (m.colorVariant.trim() || 'Standar').toLowerCase() === cleanColor
        : true)
  );

  // Latest matching motif by creation order
  const latestMotif = matching[matching.length - 1];
  const motifRolls = latestMotif
    ? params.existingRolls.filter((r) => r.motifId === latestMotif.id)
    : [];
  const activeStockRolls = latestMotif
    ? motifRolls.filter(
        (r) =>
          r.status === 'in_stock' ||
          r.status === 'pending_scan_in' ||
          r.status === 'in_transit_warehouse'
      )
    : [];
  const activeRollCount = activeStockRolls.length;
  const hasActiveMatch = activeRollCount > 0;

  if (latestMotif && !params.forceNewLot && hasActiveMatch) {
    const maxRoll = motifRolls.reduce((mx, r) => Math.max(mx, r.rollNumber), 0);
    const startRollNumber = maxRoll + 1;
    const endRollNumber = startRollNumber + count - 1;
    return {
      mode: 'continue_existing_code',
      motifCode: latestMotif.motifCode,
      motifId: latestMotif.id,
      startRollNumber,
      endRollNumber,
      hasActiveMatch,
      activeRollCount,
      reason: `Lanjut Stok Aktif — kode ${latestMotif.motifCode} (sudah ada ${activeRollCount} roll aktif di gudang), nomor roll lanjut R${pad2(startRollNumber)}–R${pad2(endRollNumber)}.`,
    };
  }

  const prefix =
    params.fabricTypeCode
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'KAIN';
  const usedCodes = new Set(params.existingMotifs.map((m) => m.motifCode.trim().toUpperCase()));
  let maxNumericSuffix = 0;
  for (const m of params.existingMotifs) {
    const match = /(\d+)$/.exec(m.motifCode.trim());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNumericSuffix) {
        maxNumericSuffix = parsed;
      }
    }
  }
  let nextLotSeq = maxNumericSuffix + 1;
  let motifCode = `MTF-${prefix}-${String(nextLotSeq).padStart(3, '0')}`;
  while (usedCodes.has(motifCode.toUpperCase())) {
    nextLotSeq += 1;
    motifCode = `MTF-${prefix}-${String(nextLotSeq).padStart(3, '0')}`;
  }

  const reason =
    params.forceNewLot && hasActiveMatch
      ? `Lot/Celupan Baru — dipisahkan dari stok aktif (${activeRollCount} roll) agar beda celupan tidak tercampur. Mulai R01–R${pad2(count)}.`
      : matching.length > 0
        ? `Motif Baru (stok lama 0 roll di gudang) — membuat kode ${motifCode} mulai R01–R${pad2(count)}.`
        : `Motif Baru — membuat kode ${motifCode} mulai R01–R${pad2(count)}.`;

  return {
    mode: 'new_motif_code',
    motifCode,
    startRollNumber: 1,
    endRollNumber: count,
    hasActiveMatch,
    activeRollCount,
    reason,
  };
}
