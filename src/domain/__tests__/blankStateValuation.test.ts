import { describe, expect, it } from 'vitest';
import { createBlankAloraState } from '../../data/seedIndex';
import { calculateFactoryValuation } from '../valuationEngine';

describe('Blank Operational State (Day-1 Go-Live)', () => {
  it('preserves users, companySettings, and fabricTypes while clearing operational data with Rp 0 valuation and 0 drift', () => {
    const blank = createBlankAloraState();

    expect(blank.users.length).toBe(6);
    expect(blank.companySettings.companyName).toBe('Alora Garment');
    expect(blank.fabricTypes.length).toBeGreaterThan(0);

    expect(blank.models).toEqual([]);
    expect(blank.workers).toEqual([]);
    expect(blank.fabricMotifs).toEqual([]);
    expect(blank.fabricRolls).toEqual([]);
    expect(blank.spks).toEqual([]);
    expect(blank.spkMotifs).toEqual([]);
    expect(blank.qcInspections).toEqual([]);
    expect(blank.fgBatches).toEqual([]);
    expect(blank.fgUnits).toEqual([]);
    expect(blank.outboundLogs).toEqual([]);
    expect(blank.inventoryItems).toEqual([]);
    expect(blank.pieceRateLedger).toEqual([]);
    expect(blank.payrollRuns).toEqual([]);
    expect(blank.auditLogs).toEqual([]);

    const report = calculateFactoryValuation({
      models: blank.models,
      motifs: blank.fabricMotifs,
      rolls: blank.fabricRolls,
      spks: blank.spks,
      spkMotifs: blank.spkMotifs,
      qcInspections: blank.qcInspections,
      fgBatches: blank.fgBatches,
      outboundLogs: blank.outboundLogs,
      customerReturns: blank.customerReturns,
      inventoryItems: blank.inventoryItems,
      inventoryTransactions: blank.inventoryTransactions,
      pieceRateLedger: blank.pieceRateLedger,
      wasteLogs: blank.wasteLogs,
    });

    expect(report.rawFabricInStockRp).toBe(0);
    expect(report.accessoriesInStockRp).toBe(0);
    expect(report.totalSpkInputsExactRp).toBe(0);
    expect(report.totalSpkAccountedExactRp).toBe(0);
    expect(report.conservationDriftExactRp).toBe(0);
    expect(report.fgReadyTotalRp).toBe(0);
    expect(report.netShippedCogsRp).toBe(0);
    expect(report.unpaidPayrollLiabilityRp).toBe(0);
  });
});
