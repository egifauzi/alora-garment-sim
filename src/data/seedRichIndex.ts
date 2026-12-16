import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type { AloraDataset } from '../store/storeTypes';
import { SEED_COMPANY_SETTINGS, SEED_USERS } from './seedMasterAndFabric';
import { SEED_WAREHOUSES } from './seedWarehouses';
import {
  RICH_FABRIC_MOTIFS,
  RICH_FABRIC_ROLLS,
  RICH_FABRIC_TYPES,
  RICH_MODELS,
  RICH_SURAT_JALAN_RETURS,
  RICH_WORKERS,
} from './seedRichMasterAndFabric';
import {
  RICH_AUDIT_LOGS,
  RICH_PAYROLL_RUNS,
  RICH_PIECE_RATE_LEDGER,
} from './seedRichPayrollAndAudit';
import {
  RICH_BUTTONING_ASSIGNMENTS,
  RICH_QC_INPROCESS_LOGS,
  RICH_QC_INSPECTIONS,
  RICH_REMNANT_STOCKS,
  RICH_REMNANT_TXS,
  RICH_SEWING_ASSIGNMENTS,
  RICH_SPKS,
  RICH_SPK_MOTIFS,
  RICH_STEAM_ENTRIES,
  RICH_WASTE_LOGS,
} from './seedRichProduction';
import {
  RICH_EXT_AUDIT_LOGS,
  RICH_EXT_BUTTONING_ASSIGNMENTS,
  RICH_EXT_FABRIC_MOTIFS,
  RICH_EXT_FABRIC_ROLLS,
  RICH_EXT_FG_BATCHES,
  RICH_EXT_FG_UNITS,
  RICH_EXT_INVENTORY_ITEMS,
  RICH_EXT_INVENTORY_TXS,
  RICH_EXT_MODELS,
  RICH_EXT_OUTBOUND_LOGS,
  RICH_EXT_PIECE_RATE_LEDGER,
  RICH_EXT_QC_INPROCESS_LOGS,
  RICH_EXT_QC_INSPECTIONS,
  RICH_EXT_REJECT_RECORDS,
  RICH_EXT_SEWING_ASSIGNMENTS,
  RICH_EXT_SPKS,
  RICH_EXT_SPK_MOTIFS,
  RICH_EXT_STEAM_ENTRIES,
  RICH_EXT_SURAT_JALAN_RETURS,
} from './seedRichExtended';
import {
  RICH_CUSTOMER_RETURNS,
  RICH_FG_BATCHES,
  RICH_FG_UNITS,
  RICH_INVENTORY_ITEMS,
  RICH_INVENTORY_TXS,
  RICH_OUTBOUND_LOGS,
} from './seedRichWarehouseAndFinance';

const RICH_SEED_NOW_ISO = '2026-12-06T09:00:00+07:00';

export const RICH_DEMO_TOTAL_ASSET_RP = 106_412_819;
export const RICH_DEMO_TOTAL_CUT_PCS = 525;

export function createRichDemoAloraState(): AloraDataset {
  return syncSpkStatuses(
    structuredClone({
      users: SEED_USERS,
      companySettings: SEED_COMPANY_SETTINGS,
      warehouses: SEED_WAREHOUSES,
      warehouseTransfers: [],
      models: [...RICH_MODELS, ...RICH_EXT_MODELS],
      workers: RICH_WORKERS,
      fabricTypes: RICH_FABRIC_TYPES,
      fabricMotifs: [...RICH_FABRIC_MOTIFS, ...RICH_EXT_FABRIC_MOTIFS],
      fabricRolls: [...RICH_FABRIC_ROLLS, ...RICH_EXT_FABRIC_ROLLS],
      suratJalanReturs: [...RICH_SURAT_JALAN_RETURS, ...RICH_EXT_SURAT_JALAN_RETURS],
      spks: [...RICH_SPKS, ...RICH_EXT_SPKS],
      spkMotifs: [...RICH_SPK_MOTIFS, ...RICH_EXT_SPK_MOTIFS],
      remnantPermakStocks: RICH_REMNANT_STOCKS,
      remnantPermakTxs: RICH_REMNANT_TXS,
      wasteLogs: RICH_WASTE_LOGS,
      sewingAssignments: [...RICH_SEWING_ASSIGNMENTS, ...RICH_EXT_SEWING_ASSIGNMENTS],
      buttoningAssignments: [...RICH_BUTTONING_ASSIGNMENTS, ...RICH_EXT_BUTTONING_ASSIGNMENTS],
      qcInProcessLogs: [...RICH_QC_INPROCESS_LOGS, ...RICH_EXT_QC_INPROCESS_LOGS],
      qcInspections: [...RICH_QC_INSPECTIONS, ...RICH_EXT_QC_INSPECTIONS],
      rejectRecords: RICH_EXT_REJECT_RECORDS,
      steamEntries: [...RICH_STEAM_ENTRIES, ...RICH_EXT_STEAM_ENTRIES],
      fgBatches: [...RICH_FG_BATCHES, ...RICH_EXT_FG_BATCHES],
      fgUnits: [...RICH_FG_UNITS, ...RICH_EXT_FG_UNITS],
      outboundLogs: [...RICH_OUTBOUND_LOGS, ...RICH_EXT_OUTBOUND_LOGS],
      customerReturns: RICH_CUSTOMER_RETURNS,
      inventoryItems: [...RICH_INVENTORY_ITEMS, ...RICH_EXT_INVENTORY_ITEMS],
      inventoryTransactions: [...RICH_INVENTORY_TXS, ...RICH_EXT_INVENTORY_TXS],
      pieceRateLedger: [...RICH_PIECE_RATE_LEDGER, ...RICH_EXT_PIECE_RATE_LEDGER],
      payrollRuns: RICH_PAYROLL_RUNS,
      auditLogs: [...RICH_EXT_AUDIT_LOGS, ...RICH_AUDIT_LOGS],
    }),
    RICH_SEED_NOW_ISO
  );
}
