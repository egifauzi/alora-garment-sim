import { useCallback, useEffect, useRef, useState } from 'react';
import type { SpkCancelEligibilityDataset } from '../../domain/spkMotifEditGuards';
import type {
  ButtoningAssignment,
  CustomerReturn,
  FabricMotif,
  FabricRoll,
  FinishedGoodsBatch,
  InventoryTransaction,
  PieceRateLedgerRow,
  ProductionSpk,
  QcInProcessLog,
  QcInspection,
  RemnantPermakTx,
  SewingAssignment,
  SpkMotifItem,
  SteamEntry,
  WasteLog,
} from '../../types';
import type { AloraSelectOption } from '../../components/shared';
import { formatQty } from '../../utils/formatters';
import type { MotifMetrics } from './spkMetricsHelper';

export type SpkActiveDialogMap = Record<string, boolean>;
export type OnSpkActiveDialogChange = (spkId: string, active: boolean) => void;

export function useActiveSpkDialogMap(): [SpkActiveDialogMap, OnSpkActiveDialogChange] {
  const [activeMap, setActiveMap] = useState<SpkActiveDialogMap>({});
  const setSpkDialogActive = useCallback((spkId: string, active: boolean) => {
    setActiveMap((prev) => {
      if (Boolean(prev[spkId]) === active) return prev;
      const next = { ...prev };
      if (active) next[spkId] = true;
      else delete next[spkId];
      return next;
    });
  }, []);
  return [activeMap, setSpkDialogActive];
}

export function useSyncSpkActiveDialog(
  spkId: string,
  active: boolean,
  onActiveDialogChange?: OnSpkActiveDialogChange,
): void {
  const cbRef = useRef(onActiveDialogChange);
  cbRef.current = onActiveDialogChange;
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    cbRef.current?.(spkId, active);
  }, [spkId, active]);

  useEffect(() => {
    return () => {
      if (activeRef.current) cbRef.current?.(spkId, false);
    };
  }, [spkId]);
}

export interface SpkGuardDatasetSource {
  spks: ProductionSpk[];
  spkMotifs: SpkMotifItem[];
  fabricRolls: FabricRoll[];
  sewingAssignments: SewingAssignment[];
  buttoningAssignments: ButtoningAssignment[];
  qcInspections: QcInspection[];
  qcInProcessLogs?: QcInProcessLog[];
  steamEntries: SteamEntry[];
  fgBatches: FinishedGoodsBatch[];
  outboundLogs?: SpkCancelEligibilityDataset['outboundLogs'];
  customerReturns?: CustomerReturn[];
  pieceRateLedger?: PieceRateLedgerRow[];
  remnantPermakTxs?: RemnantPermakTx[];
  inventoryTransactions?: InventoryTransaction[];
  wasteLogs?: WasteLog[];
}

export function buildSpkCancelEligibilityDataset(
  source: SpkGuardDatasetSource,
): SpkCancelEligibilityDataset {
  return {
    spks: source.spks,
    spkMotifs: source.spkMotifs,
    fabricRolls: source.fabricRolls,
    sewingAssignments: source.sewingAssignments,
    buttoningAssignments: source.buttoningAssignments,
    qcInspections: source.qcInspections,
    qcInProcessLogs: source.qcInProcessLogs ?? [],
    steamEntries: source.steamEntries,
    fgBatches: source.fgBatches,
    outboundLogs: source.outboundLogs ?? [],
    customerReturns: source.customerReturns ?? [],
    pieceRateLedger: source.pieceRateLedger ?? [],
    remnantPermakTxs: source.remnantPermakTxs ?? [],
    inventoryTransactions: source.inventoryTransactions ?? [],
    wasteLogs: source.wasteLogs ?? [],
  };
}

export function buildAvailableSpkMotifOptions(
  fabricMotifs: readonly FabricMotif[],
  fabricRolls: readonly FabricRoll[],
  motifs: readonly MotifMetrics[],
): AloraSelectOption[] {
  const usedMotifIds = new Set(motifs.map((m) => m.spkMotif.motifId));
  return fabricMotifs
    .filter((m) => m.isActive && !usedMotifIds.has(m.id))
    .map((m) => {
      const inStock = fabricRolls.filter(
        (r) => r.motifId === m.id && r.status === 'in_stock',
      );
      const totalYards = inStock.reduce((sum, r) => sum + r.yardInitial, 0);
      return {
        value: m.id,
        entityKind: 'motif',
        label: `${m.motifCode} — ${m.motifName} (${m.colorVariant})`,
        sublabel: `Stok Rak: ${inStock.length} Roll (${formatQty(totalYards, 'Yd')})`,
        thumbnailSrc: m.photoUrl,
        thumbnailAlt: m.motifName,
        thumbnailColorHint: m.colorVariant,
        thumbnailInitials: m.motifCode,
        showThumbnail: true,
        previewFacts: [
          { label: 'Stok Rak', value: `${inStock.length} Roll (${formatQty(totalYards, 'Yd')})` },
          { label: 'Seri Warna', value: m.colorVariant },
        ],
      };
    });
}
