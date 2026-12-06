import { describe, expect, it } from 'vitest';
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import type { UserProfile, UserRole } from '../../types';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import { computeMinStockAlerts } from '../../store/inventoryActions';
import { buildOperationalInsights } from '../operationalInsights';

describe('A2UI + EGM Operational Insights Engine & Financial Privacy Guard', () => {
  it('leaks 0% financial cards or "rp" strings to all 4 non-financial roles even when financial anomalies exist', () => {
    const state = createInitialAloraState();

    // Inject financial anomalies: pending_finance roll + Rp 0 sewing rate model + unpaid payroll
    state.fabricRolls[0] = {
      ...state.fabricRolls[0],
      priceStatus: 'pending_finance',
      pricePerYardRp: 0,
    };
    state.models.push({
      id: 'mdl-zero-rate',
      modelCode: 'MDL-ZRO',
      modelName: 'Model Baru Tanpa Tarif',
      category: 'Gamis',
      samplePhotoUrl: '',
      closureType: 'zipper',
      titikKancing: 0,
      sewingRateRp: 0,
      cmtRateRp: 0,
      lubangRatePerTitikRp: 0,
      pasangRatePerTitikRp: 0,
      sellingPriceEstimateRp: 0,
      isActive: true,
      createdAt: '2026-12-04',
      updatedAt: '2026-12-04',
    });

    const nonFinancialRoles: UserRole[] = [
      'koordinator_produksi',
      'admin_produksi',
      'admin_gudang',
      'admin_inventory',
    ];

    for (const role of nonFinancialRoles) {
      const viewer = state.users.find((u) => u.role === role)!;
      const allowedTabs = getEffectiveAllowedTabs(
        viewer,
        state.companySettings.enablePayrollModule
      );
      const cards = buildOperationalInsights({
        viewer,
        allowedTabs,
        fabricRolls: state.fabricRolls,
        spks: state.spks,
        spkMotifs: state.spkMotifs,
        models: state.models,
        sewingAssignments: state.sewingAssignments,
        buttoningAssignments: state.buttoningAssignments,
        qcInspections: state.qcInspections,
        steamEntries: state.steamEntries,
        fgBatches: state.fgBatches,
        minStockAlerts: computeMinStockAlerts(state),
        pieceRateLedger: state.pieceRateLedger,
        enablePayrollModule: true,
      });

      expect(cards.length).toBeGreaterThanOrEqual(1);
      expect(cards.length).toBeLessThanOrEqual(4);
      expect(
        cards.every((c) => !c.isFinancial && !/rp/i.test(JSON.stringify(c)))
      ).toBe(true);
      expect(cards.every((c) => allowedTabs.includes(c.targetTab))).toBe(true);
    }
  });

  it('enforces B2 role honesty: Owner and Admin Finance receive only executable financial cards unless granted extraCapabilities', () => {
    const state = createInitialAloraState();
    state.fabricRolls[0] = { ...state.fabricRolls[0], priceStatus: 'pending_finance' };
    state.models[0] = { ...state.models[0], sewingRateRp: 0 };

    const owner = state.users.find((u) => u.role === 'owner')!;
    const ownerTabs = getEffectiveAllowedTabs(owner, true);
    const ownerCards = buildOperationalInsights({
      viewer: owner,
      allowedTabs: ownerTabs,
      fabricRolls: state.fabricRolls,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      models: state.models,
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      minStockAlerts: computeMinStockAlerts(state),
      pieceRateLedger: state.pieceRateLedger,
      enablePayrollModule: true,
    });

    expect(ownerCards.map((c) => c.id)).toEqual([
      'ins-nota-kain',
      'ins-tarif-kosong',
      'ins-antrean-kancing',
      'ins-upah-belum-lunas',
    ]);
    expect(ownerCards[0].severity).toBe('critical');
    expect(
      ownerCards
        .filter((c) => c.id !== 'ins-antrean-kancing')
        .every((c) => c.isFinancial)
    ).toBe(true);
    expect(
      ownerCards.find((c) => c.id === 'ins-antrean-kancing')?.actionLabel
    ).toBe('Pantau Antrean Kancing');

    // Granting extraCapabilities unlocks warehouse/production write cards cleanly
    const ownerWithGudang: UserProfile = {
      ...owner,
      extraCapabilities: ['admin_gudang'],
    };
    const elevatedCards = buildOperationalInsights({
      viewer: ownerWithGudang,
      allowedTabs: getEffectiveAllowedTabs(ownerWithGudang, true),
      fabricRolls: state.fabricRolls,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      models: state.models,
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      minStockAlerts: computeMinStockAlerts(state),
      pieceRateLedger: state.pieceRateLedger,
      enablePayrollModule: true,
    });
    expect(elevatedCards.some((c) => c.id === 'ins-karantina-kain')).toBe(true);

    // Admin Finance only sees executable financial cards within allowedTabs
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const finTabs = getEffectiveAllowedTabs(finance, true);
    const finCards = buildOperationalInsights({
      viewer: finance,
      allowedTabs: finTabs,
      fabricRolls: state.fabricRolls,
      spks: state.spks,
      spkMotifs: state.spkMotifs,
      models: state.models,
      sewingAssignments: state.sewingAssignments,
      buttoningAssignments: state.buttoningAssignments,
      qcInspections: state.qcInspections,
      steamEntries: state.steamEntries,
      fgBatches: state.fgBatches,
      minStockAlerts: computeMinStockAlerts(state),
      pieceRateLedger: state.pieceRateLedger,
      enablePayrollModule: true,
    });
    expect(finCards.every((c) => finTabs.includes(c.targetTab))).toBe(true);
    expect(finCards.map((c) => c.id)).toEqual([
      'ins-nota-kain',
      'ins-tarif-kosong',
      'ins-upah-belum-lunas',
    ]);
  });

  it('returns 1 calm healthy card on a blank operational dataset', () => {
    const blank = createBlankAloraState();
    const owner = blank.users.find((u) => u.role === 'owner')!;
    const cards = buildOperationalInsights({
      viewer: owner,
      allowedTabs: getEffectiveAllowedTabs(owner, true),
      fabricRolls: blank.fabricRolls,
      spks: blank.spks,
      spkMotifs: blank.spkMotifs,
      models: blank.models,
      sewingAssignments: blank.sewingAssignments,
      buttoningAssignments: blank.buttoningAssignments,
      qcInspections: blank.qcInspections,
      steamEntries: blank.steamEntries,
      fgBatches: blank.fgBatches,
      minStockAlerts: [],
      pieceRateLedger: blank.pieceRateLedger,
      enablePayrollModule: true,
    });

    expect(cards).toHaveLength(1);
    expect(cards[0].severity).toBe('healthy');
    expect(cards[0].title).toBe('Alur Produksi Terkendali');
    expect(cards[0].targetTab).toBe('dashboard');
  });
});
