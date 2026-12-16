import { calculateFactoryValuation, type ValuationLedgerInput } from '../domain/valuationEngine';
import type { FactoryValuationReport } from '../types';
import type { AloraDataset } from './storeTypes';

type ValuationLedgerKey = readonly [
  AloraDataset['models'], AloraDataset['fabricMotifs'], AloraDataset['fabricRolls'],
  AloraDataset['suratJalanReturs'], AloraDataset['spks'], AloraDataset['spkMotifs'],
  AloraDataset['qcInspections'], AloraDataset['fgBatches'], AloraDataset['outboundLogs'],
  AloraDataset['customerReturns'], AloraDataset['inventoryItems'], AloraDataset['inventoryTransactions'],
  AloraDataset['pieceRateLedger'], AloraDataset['wasteLogs'],
];

interface ValuationCacheEntry {
  key: ValuationLedgerKey;
  report: FactoryValuationReport;
}

const MAX_RECENT_ENTRIES = 2;
const datasetReportMap = new WeakMap<AloraDataset, FactoryValuationReport>();
const recentEntries: ValuationCacheEntry[] = [];

function extractLedgerKey(d: AloraDataset): ValuationLedgerKey {
  return [
    d.models, d.fabricMotifs, d.fabricRolls, d.suratJalanReturs, d.spks, d.spkMotifs,
    d.qcInspections, d.fgBatches, d.outboundLogs, d.customerReturns, d.inventoryItems,
    d.inventoryTransactions, d.pieceRateLedger, d.wasteLogs,
  ];
}

function keysEqual(a: ValuationLedgerKey, b: ValuationLedgerKey): boolean {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export function buildValuationInput(
  d: AloraDataset,
  periodFilter?: { fromDate?: string; toDate?: string },
): ValuationLedgerInput {
  return {
    models: d.models, motifs: d.fabricMotifs, rolls: d.fabricRolls,
    suratJalanReturs: d.suratJalanReturs, spks: d.spks, spkMotifs: d.spkMotifs,
    qcInspections: d.qcInspections, fgBatches: d.fgBatches, outboundLogs: d.outboundLogs,
    customerReturns: d.customerReturns, inventoryItems: d.inventoryItems,
    inventoryTransactions: d.inventoryTransactions, pieceRateLedger: d.pieceRateLedger,
    wasteLogs: d.wasteLogs, periodFilter,
  };
}

export function getCachedFactoryValuation(dataset: AloraDataset): FactoryValuationReport {
  const byObject = datasetReportMap.get(dataset);
  if (byObject) return byObject;

  const key = extractLedgerKey(dataset);
  for (let i = 0; i < recentEntries.length; i += 1) {
    if (keysEqual(recentEntries[i].key, key)) {
      const hit = recentEntries[i].report;
      datasetReportMap.set(dataset, hit);
      return hit;
    }
  }

  const report = calculateFactoryValuation(buildValuationInput(dataset));
  datasetReportMap.set(dataset, report);
  recentEntries.unshift({ key, report });
  if (recentEntries.length > MAX_RECENT_ENTRIES) recentEntries.pop();
  return report;
}
