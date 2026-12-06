import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { bindStoreActions } from '../../store/bindStoreActions';
import {
  applyCreateSuratJalanRetur,
  applyDeleteFabricType,
  applyReceiveFabricRolls,
  applyScanInFabricRolls,
  applyScanOutRollsToSpk,
  applySetFabricTypeActive,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import {
  applyLogCustomerReturn,
  applyRecordFgOutbound,
  applyResolveCustomerReturnQc,
  applyScanInFgBatchOrUnits,
} from '../../store/fgActions';
import {
  applyEditInventoryItem,
  applyInventoryTransaction,
} from '../../store/inventoryActions';
import {
  applyRecordQcInspection,
  applyRecordSteamHandover,
} from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
  applyFlagDefectiveRollAtCutting,
  applySaveCuttingBreakdown,
  applyTransferSewingWork,
  applyWasteAndPermakHelpers,
} from '../../store/spkAndSewingActions';
import type { UserProfile } from '../../types';

describe('PT-6 Defensive Store Capability Guards — Sibling Coverage, Delegation & Exclusions', () => {
  it('blocks unauthorized actors and null actors across all operational floor, warehouse, SPK & inventory actions', () => {
    let base = createInitialAloraState();
    const owner = base.users.find((u) => u.role === 'owner')!;
    const finance = base.users.find((u) => u.role === 'admin_finance')!;
    const koord = base.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = base.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = base.users.find((u) => u.role === 'admin_produksi')!;

    // Prepare a customer return & issued roll & pending FG batch so valid targets exist
    const scanOut = applyScanOutRollsToSpk(base, gudang, 'spk-2026-001', ['ALR-R-000103'], {
      allowOverTarget: true,
      overTargetReason: 'Pengganti roll belang',
    });
    expect(scanOut.ok).toBe(true);
    base = scanOut.data!.next;

    const steamRes = applyRecordSteamHandover(base, produksi, {
      spkMotifId: 'spkm-001-polka',
      steamedPcs: 2,
      trackingMode: 'batch',
    });
    expect(steamRes.ok).toBe(true);
    base = steamRes.data!.next;
    const pendingFgBatch = steamRes.data!.batch;

    const custRet = applyLogCustomerReturn(base, gudang, {
      batchId: 'fgb-001',
      outboundId: 'out-001',
      qtyPcs: 1,
      reason: 'Uji retur',
    });
    expect(custRet.ok).toBe(true);
    base = custRet.data!.next;
    const retId = custRet.data!.customerReturn.id;

    // 1. SPK Koordinator action blocked for non-koordinator
    for (const bad of [null, owner, finance, gudang, produksi]) {
      expect(
        applyCreateMultiMotifSpk(base, bad, {
          modelId: 'mdl-melisa',
          motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 1 }],
        }).ok
      ).toBe(false);
    }

    // 2. Admin Produksi floor actions + siblings blocked for non-produksi
    for (const bad of [null, owner, finance, koord, gudang]) {
      expect(
        applyFlagDefectiveRollAtCutting(base, bad, {
          qrCode: 'ALR-R-000103',
          yardReturned: 10,
          defectReason: 'Belang',
        }).ok
      ).toBe(false);
      expect(
        applySaveCuttingBreakdown(base, bad, {
          spkMotifId: 'spkm-001-polka',
          sizeCutBreakdown: { ALL: 60, S: 0, M: 0, L: 0, XL: 0 },
        }).ok
      ).toBe(false);
      expect(
        applyWasteAndPermakHelpers(base, bad, {
          kind: 'permak',
          motifId: 'mtf-polka-navy',
          meters: 0.5,
        }).ok
      ).toBe(false);
      expect(
        applyAssignSewingWork(base, bad, {
          spkMotifId: 'spkm-001-floral',
          workerId: 'wrk-elis',
          assignedPcs: 2,
        }).ok
      ).toBe(false);
      expect(
        applyTransferSewingWork(base, bad, {
          sourceAssignmentId: 'sew-002',
          targetWorkerId: 'wrk-asep',
          transferPcs: 2,
        }).ok
      ).toBe(false);
      expect(
        applyAssignButtoning(base, bad, {
          spkMotifId: 'spkm-001-floral',
          mode: 'combined',
          lubangWorkerId: 'wrk-knc-yani',
          pasangWorkerId: 'wrk-knc-yani',
          qtyPcs: 2,
        }).ok
      ).toBe(false);
      expect(
        applyRecordQcInspection(base, bad, {
          sewingAssignmentId: 'sew-002',
          buttoningAssignmentId: 'btn-002',
          passedGradeAPcs: 2,
          reworkSeamPcs: 0,
          reworkPanelPcs: 0,
          permakMetersUsed: 0,
          gradeBKainPcs: 0,
          gradeBJahitPcs: 0,
        }).ok
      ).toBe(false);
      expect(
        applyRecordSteamHandover(base, bad, {
          spkMotifId: 'spkm-001-polka',
          steamedPcs: 2,
          trackingMode: 'batch',
        }).ok
      ).toBe(false);
      expect(
        applyResolveCustomerReturnQc(base, bad, {
          returnId: retId,
          finalGrade: 'A',
        }).ok
      ).toBe(false);
    }

    // 3. Admin Gudang actions + siblings blocked for non-gudang
    for (const bad of [null, owner, finance, koord, produksi]) {
      expect(applyDeleteFabricType(base, bad, 'ft-poplin').ok).toBe(false);
      expect(applySetFabricTypeActive(base, bad, 'ft-poplin', false).ok).toBe(false);
      expect(
        applyReceiveFabricRolls(base, bad, {
          fabricTypeId: 'ft-rayon-twill',
          motifName: 'Baru',
          colorVariant: 'Hitam',
          supplierName: 'PT X',
          rackLocation: 'RAK-A1',
          rollCount: 1,
          yardPerRoll: 60,
          pricePerYardRp: 22000,
        }).ok
      ).toBe(false);
      expect(applyScanInFabricRolls(base, bad, ['ALR-R-000202']).ok).toBe(false);
      expect(applyScanOutRollsToSpk(base, bad, 'spk-2026-002', ['ALR-R-000302']).ok).toBe(false);
      expect(
        applyCreateSuratJalanRetur(base, bad, {
          supplierName: 'PT Tekstil Bandung Jaya',
          rollIds: ['roll-002'],
        }).ok
      ).toBe(false);
      expect(
        applyScanInFgBatchOrUnits(base, bad, {
          batchId: pendingFgBatch.id,
          scannedQrs: [pendingFgBatch.batchQr],
        }).ok
      ).toBe(false);
      expect(
        applyRecordFgOutbound(base, bad, {
          batchId: 'fgb-001',
          qtyPcs: 1,
          destination: 'Toko Uji',
        }).ok
      ).toBe(false);
      expect(
        applyLogCustomerReturn(base, bad, {
          batchId: 'fgb-001',
          outboundId: 'out-001',
          qtyPcs: 1,
          reason: 'Retur',
        }).ok
      ).toBe(false);
    }

    // 4. Admin Inventory actions + siblings blocked for non-inventory
    const targetItem = base.inventoryItems[0];
    for (const bad of [null, owner, finance, koord, gudang, produksi]) {
      expect(
        applyEditInventoryItem(base, bad, {
          itemId: targetItem.id,
          skuCode: targetItem.skuCode,
          name: targetItem.name,
          category: targetItem.category,
          unit: targetItem.unit,
          minStock: targetItem.minStock,
          unitPriceRp: targetItem.unitPriceRp,
        }).ok
      ).toBe(false);
      expect(
        applyInventoryTransaction(base, bad, {
          itemId: targetItem.id,
          txType: 'in',
          qty: 5,
        }).ok
      ).toBe(false);
    }

    // 5. Runtime bindStoreActions guards addFabricType & addInventoryItem without committing
    let committed = false;
    const boundOwner = bindStoreActions(base, owner, () => {
      committed = true;
    });
    expect(boundOwner.addFabricType('LINEN', 'Linen Atelier').ok).toBe(false);
    expect(
      boundOwner.addInventoryItem({
        skuCode: 'ACC-NEW-99',
        name: 'Benang Uji',
        category: 'aksesoris',
        unit: 'cones',
        minStock: 10,
        unitPriceRp: 12000,
      }).ok
    ).toBe(false);
    expect(committed).toBe(false);
  });

  it('permits delegated extraCapabilities actors and keeps applyUpdateSuratJalanStatus untouched for Finance', () => {
    const seed = createInitialAloraState();
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

    const delegatedProd: UserProfile = { ...koord, extraCapabilities: ['admin_produksi'] };
    const delegatedGudang: UserProfile = { ...koord, extraCapabilities: ['admin_gudang'] };
    const delegatedInv: UserProfile = { ...gudang, extraCapabilities: ['admin_inventory'] };

    expect(
      applyWasteAndPermakHelpers(seed, delegatedProd, {
        kind: 'permak',
        motifId: 'mtf-polka-navy',
        meters: 0.75,
      }).ok
    ).toBe(true);
    expect(applyScanInFabricRolls(seed, delegatedGudang, ['ALR-R-000202']).ok).toBe(true);
    expect(
      applyInventoryTransaction(seed, delegatedInv, {
        itemId: seed.inventoryItems[0].id,
        txType: 'in',
        qty: 10,
      }).ok
    ).toBe(true);

    // Two-stage SJ Retur: Stage 1 Gudang -> Stage 2 Finance
    const sjCreated = applyCreateSuratJalanRetur(seed, gudang, {
      supplierName: 'PT Tekstil Bandung Jaya',
      rollIds: ['roll-002'],
    });
    expect(sjCreated.ok).toBe(true);
    const sjShipped = applyUpdateSuratJalanStatus(sjCreated.data!.next, gudang, {
      sjId: sjCreated.data!.sj.id,
      status: 'dikirim_ke_supplier',
    });
    expect(sjShipped.ok).toBe(true);
    const finSettle = applyUpdateSuratJalanStatus(sjShipped.data!, finance, {
      sjId: sjCreated.data!.sj.id,
      status: 'selesai_retur',
      settlementType: 'credit_note',
      settlementAmountRp: sjCreated.data!.sj.settlementAmountRp,
    });
    expect(finSettle.ok).toBe(true);
  });
});
