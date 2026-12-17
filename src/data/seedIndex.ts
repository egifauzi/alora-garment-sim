import { syncSpkStatuses } from '../domain/spkStatusDerivation';
import type { AloraDataset } from '../store/storeTypes';
import type { CompanySettings, UserProfile, WarehouseSite } from '../types';
import { SEED_WAREHOUSES } from './seedWarehouses';
import {
  SEED_COMPANY_SETTINGS,
  SEED_FABRIC_MOTIFS,
  SEED_FABRIC_ROLLS,
  SEED_FABRIC_TYPES,
  SEED_MODELS,
  SEED_SURAT_JALAN_RETURS,
  SEED_USERS,
  SEED_WORKERS,
} from './seedMasterAndFabric';
import {
  SEED_BUTTONING_ASSIGNMENTS,
  SEED_QC_INPROCESS_LOGS,
  SEED_QC_INSPECTIONS,
  SEED_REMNANT_STOCKS,
  SEED_REMNANT_TXS,
  SEED_SEWING_ASSIGNMENTS,
  SEED_SPKS,
  SEED_SPK_MOTIFS,
  SEED_STEAM_ENTRIES,
  SEED_WASTE_LOGS,
} from './seedProduction';
import {
  SEED_AUDIT_LOGS,
  SEED_CUSTOMER_RETURNS,
  SEED_FG_BATCHES,
  SEED_FG_UNITS,
  SEED_INVENTORY_ITEMS,
  SEED_INVENTORY_TXS,
  SEED_OUTBOUND_LOGS,
  SEED_PAYROLL_RUNS,
  SEED_PIECE_RATE_LEDGER,
} from './seedWarehouseAndFinance';

export function createInitialAloraState(): AloraDataset {
  return syncSpkStatuses(
    structuredClone({
      users: SEED_USERS,
      companySettings: SEED_COMPANY_SETTINGS,
      warehouses: SEED_WAREHOUSES,
      warehouseTransfers: [],
      models: SEED_MODELS,
      workers: SEED_WORKERS,
      fabricTypes: SEED_FABRIC_TYPES,
      fabricMotifs: SEED_FABRIC_MOTIFS,
      fabricRolls: SEED_FABRIC_ROLLS,
      suratJalanReturs: SEED_SURAT_JALAN_RETURS,
      spks: SEED_SPKS,
      spkMotifs: SEED_SPK_MOTIFS,
      remnantPermakStocks: SEED_REMNANT_STOCKS,
      remnantPermakTxs: SEED_REMNANT_TXS,
      wasteLogs: SEED_WASTE_LOGS,
      sewingAssignments: SEED_SEWING_ASSIGNMENTS,
      buttoningAssignments: SEED_BUTTONING_ASSIGNMENTS,
      qcInProcessLogs: SEED_QC_INPROCESS_LOGS,
      qcInspections: SEED_QC_INSPECTIONS,
      rejectRecords: [],
      steamEntries: SEED_STEAM_ENTRIES,
      fgBatches: SEED_FG_BATCHES,
      fgUnits: SEED_FG_UNITS,
      outboundLogs: SEED_OUTBOUND_LOGS,
      customerReturns: SEED_CUSTOMER_RETURNS,
      inventoryItems: SEED_INVENTORY_ITEMS,
      inventoryTransactions: SEED_INVENTORY_TXS,
      pieceRateLedger: SEED_PIECE_RATE_LEDGER,
      payrollRuns: SEED_PAYROLL_RUNS,
      auditLogs: SEED_AUDIT_LOGS,
    })
  );
}

export function parseStrictBooleanFlag(value: unknown): boolean {
  return value === true || value === 'true';
}

export function createBlankAloraState(
  existingSettings?: CompanySettings,
  existingUsers?: UserProfile[],
  existingWarehouses?: WarehouseSite[]
): AloraDataset {
  const baseSettings = existingSettings ?? SEED_COMPANY_SETTINGS;
  const blankCompanySettings: CompanySettings = {
    ...baseSettings,
    enablePayrollModule: false,
    enableMultiWarehouse: false,
  };
  return structuredClone({
    users: existingUsers && existingUsers.length > 0 ? existingUsers : SEED_USERS,
    companySettings: blankCompanySettings,
    warehouses:
      existingWarehouses && existingWarehouses.length > 0 ? existingWarehouses : SEED_WAREHOUSES,
    warehouseTransfers: [],
    models: [],
    workers: [],
    fabricTypes: [],
    fabricMotifs: [],
    fabricRolls: [],
    suratJalanReturs: [],
    spks: [],
    spkMotifs: [],
    remnantPermakStocks: [],
    remnantPermakTxs: [],
    wasteLogs: [],
    sewingAssignments: [],
    buttoningAssignments: [],
    qcInProcessLogs: [],
    qcInspections: [],
    rejectRecords: [],
    steamEntries: [],
    fgBatches: [],
    fgUnits: [],
    outboundLogs: [],
    customerReturns: [],
    inventoryItems: [],
    inventoryTransactions: [],
    pieceRateLedger: [],
    payrollRuns: [],
    auditLogs: [],
  });
}

export { createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS } from './seedRichIndex';

