import { describe, expect, it } from 'vitest';
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import { describeFabricRollState } from '../../features/gudang-kain/fabricUiHelpers';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  matchHybridUserLogin,
  normalizeAccountIdentifier,
} from '../../store/authSessionHelpers';
import {
  applyAddFabricType,
  applyDeleteFabricType,
  applyReceiveFabricRolls,
  applySetFabricTypeActive,
} from '../../store/fabricActions';
import {
  applyCreateUserAccount,
  applyResetUserPin,
  applyUpdateUserIdentity,
} from '../../store/userManagementActions';
import type { FabricRoll, SuratJalanRetur } from '../../types';
import { resolveRepeatOrderMotif } from '../quotaGuards';
import { calculateFactoryValuation } from '../valuationEngine';

describe('MUSYAWARAH_07 Regressions (F-G1, F-G3, F-G5, F-G6, F-G7, F-G9, F-G11)', () => {
  it('F-G1: rejects note-only adjustmentRp=0, allows non-zero without note, clears note on reset to 0', () => {
    const state = createInitialAloraState();
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const unpaidRow = state.pieceRateLedger.find((r) => r.status === 'unpaid');
    expect(unpaidRow).toBeDefined();

    const rejected = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'adjust_ledger',
      rowId: unpaidRow!.id,
      adjustmentRp: 0,
      adjustmentNote: 'Bonus lembur tanpa nominal',
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.message).toContain('nominal');

    const bonusNoNote = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'adjust_ledger',
      rowId: unpaidRow!.id,
      adjustmentRp: 15000,
      adjustmentNote: '   ',
    });
    expect(bonusNoNote.ok).toBe(true);
    const updatedRow = bonusNoNote.data!.next.pieceRateLedger.find((r) => r.id === unpaidRow!.id)!;
    expect(updatedRow.adjustmentRp).toBe(15000);
    expect(updatedRow.adjustmentNote).toBeUndefined();

    const withNote = applyAdminAndPayrollHelpers(bonusNoNote.data!.next, finance, {
      kind: 'adjust_ledger',
      rowId: unpaidRow!.id,
      adjustmentRp: 20000,
      adjustmentNote: 'Insentif kejar target',
    });
    expect(withNote.ok).toBe(true);
    expect(
      withNote.data!.next.pieceRateLedger.find((r) => r.id === unpaidRow!.id)?.adjustmentNote
    ).toBe('Insentif kejar target');

    const cleared = applyAdminAndPayrollHelpers(withNote.data!.next, finance, {
      kind: 'adjust_ledger',
      rowId: unpaidRow!.id,
      adjustmentRp: 0,
      adjustmentNote: '',
    });
    expect(cleared.ok).toBe(true);
    const clearedRow = cleared.data!.next.pieceRateLedger.find((r) => r.id === unpaidRow!.id)!;
    expect(clearedRow.adjustmentRp).toBe(0);
    expect(clearedRow.adjustmentNote).toBeUndefined();
  });

  it('F-G3: hybrid login (username & email), Owner CRUD/PIN reset, non-Owner guard & last-Owner lock', () => {
    const state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;

    // Seed hybrid login by username and by email
    const byUsername = matchHybridUserLogin(state.users, 'gudang', '4444');
    expect(byUsername.kind).toBe('user');
    if (byUsername.kind === 'user') expect(byUsername.user.id).toBe('usr-gudang-dedi');

    const byEmail = matchHybridUserLogin(state.users, 'gudang@aloragarment.id', '4444');
    expect(byEmail.kind).toBe('user');
    if (byEmail.kind === 'user') expect(byEmail.user.id).toBe('usr-gudang-dedi');

    const devShort = matchHybridUserLogin(state.users, 'dev', '9999');
    expect(devShort.kind).toBe('dev');

    // Normalize helper produces Supabase-compatible email for username-only
    const norm = normalizeAccountIdentifier('Sinta2');
    expect(norm.valid).toBe(true);
    expect(norm.isEmail).toBe(false);
    expect(norm.username).toBe('sinta2');
    expect(norm.email).toBe('sinta2@internal.aloragarment.id');

    // Non-Owner blocked
    const nonOwnerAttempt = applyCreateUserAccount(state, finance, {
      fullName: 'Staf Ilegal',
      identifier: 'ilegal1',
      role: 'admin_produksi',
      pinCode: '7777',
    });
    expect(nonOwnerAttempt.ok).toBe(false);

    // Owner creates user by username
    const created = applyCreateUserAccount(state, owner, {
      fullName: 'Sinta Shift 2',
      identifier: 'sinta2',
      role: 'admin_produksi',
      extraCapabilities: ['admin_produksi', 'admin_inventory'],
      pinCode: '5678',
    });
    expect(created.ok).toBe(true);
    const createdUser = created.data!.user;
    expect(createdUser.username).toBe('sinta2');
    expect(createdUser.email).toBe('sinta2@internal.aloragarment.id');
    expect(createdUser.extraCapabilities).toEqual(['admin_inventory']);
    expect(created.data!.next.auditLogs[0].summary).not.toContain('5678');

    // Edit identity
    const edited = applyUpdateUserIdentity(created.data!.next, owner, {
      userId: createdUser.id,
      fullName: 'Sinta Shift Malam',
      identifier: 'sinta_malam',
    });
    expect(edited.ok).toBe(true);
    expect(edited.data!.user.username).toBe('sinta_malam');

    // Reset PIN (PIN must not leak into audit summary)
    const reset = applyResetUserPin(edited.data!.next, owner, {
      userId: createdUser.id,
      newPinCode: '8899',
    });
    expect(reset.ok).toBe(true);
    expect(reset.data!.auditLogs[0].summary).not.toContain('8899');

    // Login with new username & new PIN succeeds; old PIN fails
    expect(matchHybridUserLogin(reset.data!.users, 'sinta_malam', '5678').kind).toBe('error');
    const loginNew = matchHybridUserLogin(reset.data!.users, 'sinta_malam', '8899');
    expect(loginNew.kind).toBe('user');
    if (loginNew.kind === 'user') expect(loginNew.user.id).toBe(createdUser.id);

    // Protect last active Owner from deactivation or demotion
    const deactivateOwner = applyAdminAndPayrollHelpers(reset.data!, owner, {
      kind: 'update_user',
      userId: owner.id,
      role: 'owner',
      extraCapabilities: [],
      isActive: false,
    });
    expect(deactivateOwner.ok).toBe(false);

    const demoteOwner = applyAdminAndPayrollHelpers(reset.data!, owner, {
      kind: 'update_user',
      userId: owner.id,
      role: 'admin_finance',
      extraCapabilities: [],
      isActive: true,
    });
    expect(demoteOwner.ok).toBe(false);
  });

  it('F-G5: blank state clears fabricTypes; delete blocked when used by motifs, archive/restore keeps motifCode', () => {
    const blank = createBlankAloraState();
    expect(blank.fabricTypes).toEqual([]);

    const state = createInitialAloraState();
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const rayon = state.fabricTypes.find((ft) => ft.id === 'ft-rayon-twill')!;
    const poplin = state.fabricTypes.find((ft) => ft.id === 'ft-poplin')!;
    const rayonMotifCodesBefore = state.fabricMotifs
      .filter((m) => m.fabricTypeId === rayon.id)
      .map((m) => m.motifCode);

    // Blocked when used by motifs (mentions exact count `3 motif`)
    const blockedDel = applyDeleteFabricType(state, gudang, rayon.id);
    expect(blockedDel.ok).toBe(false);
    expect(blockedDel.message).toContain(`${rayonMotifCodesBefore.length} motif`);

    // Succeeds when 0 motifs use it (ft-poplin has 0 motifs in seed)
    const okDel = applyDeleteFabricType(state, gudang, poplin.id);
    expect(okDel.ok).toBe(true);
    expect(okDel.data!.fabricTypes.some((ft) => ft.id === poplin.id)).toBe(false);

    // Archive & restore without changing any existing motif.motifCode
    const archived = applySetFabricTypeActive(okDel.data!, gudang, rayon.id, false);
    expect(archived.ok).toBe(true);
    expect(archived.data!.fabricTypes.find((ft) => ft.id === rayon.id)?.isActive).toBe(false);
    expect(
      archived.data!.fabricMotifs
        .filter((m) => m.fabricTypeId === rayon.id)
        .map((m) => m.motifCode)
    ).toEqual(rayonMotifCodesBefore);

    const restored = applySetFabricTypeActive(archived.data!, gudang, rayon.id, true);
    expect(restored.ok).toBe(true);
    expect(restored.data!.fabricTypes.find((ft) => ft.id === rayon.id)?.isActive).toBe(true);
  });

  it('F-G6: roll QR starts at ALR-R-000001 on blank state and continues monotonically on populated state', () => {
    const blank = createBlankAloraState();
    const gudang = blank.users.find((u) => u.role === 'admin_gudang')!;
    const addedType = applyAddFabricType(blank, 'RTWL', 'Rayon Twill');
    expect(addedType.ok).toBe(true);

    const grnBlank = applyReceiveFabricRolls(addedType.data!.next, gudang, {
      fabricTypeId: addedType.data!.fabricType.id,
      motifName: 'Polos Navy',
      colorVariant: 'Navy',
      supplierName: 'PT Tekstil Bandung',
      rackLocation: 'RAK-A1',
      rollCount: 2,
      yardPerRoll: 100,
      pricePerYardRp: 22000,
    });
    expect(grnBlank.ok).toBe(true);
    expect(grnBlank.data!.rolls.map((r) => r.qrCode)).toEqual([
      'ALR-R-000001',
      'ALR-R-000002',
    ]);

    const populated = createInitialAloraState();
    const existingQrsBefore = populated.fabricRolls.map((r) => r.qrCode);
    const grnPop = applyReceiveFabricRolls(populated, gudang, {
      fabricTypeId: 'ft-crinkle',
      motifName: 'Polos Airflow Mocha',
      colorVariant: 'Mocha Latte',
      supplierName: 'PT Tekstil Bandung Jaya',
      rackLocation: 'RAK-B1',
      rollCount: 1,
      yardPerRoll: 95,
      pricePerYardRp: 24000,
    });
    expect(grnPop.ok).toBe(true);
    expect(grnPop.data!.rolls[0].qrCode).toBe('ALR-R-000303');
    // Existing rolls are never renumbered
    expect(grnPop.data!.next.fabricRolls.slice(0, existingQrsBefore.length).map((r) => r.qrCode)).toEqual(
      existingQrsBefore
    );
  });

  it('F-G7: describeFabricRollState names exact rack, SPK code, and Surat Jalan Retur', () => {
    const state = createInitialAloraState();
    const rollInStock = state.fabricRolls.find((r) => r.status === 'in_stock' && r.rackLocation === 'RAK-A1')!;
    expect(describeFabricRollState(rollInStock, state.spks, state.suratJalanReturs)).toContain('RAK-A1');

    const rollSpk = state.fabricRolls.find((r) => r.spkId === 'spk-2026-001' && r.status === 'consumed_in_spk')!;
    expect(describeFabricRollState(rollSpk, state.spks, state.suratJalanReturs)).toContain('SPK-2612-001');

    const sj: SuratJalanRetur = {
      id: 'sjr-test-1',
      sjNumber: 'SJR-ALR-0001',
      supplierName: 'PT Tekstil Bandung Jaya',
      status: 'dikirim_ke_supplier',
      settlementType: 'pending',
      settlementAmountRp: 1760000,
      rollIds: ['roll-002'],
      createdAt: '2026-12-04T08:00:00+07:00',
    };
    const rollReturned: FabricRoll = {
      ...state.fabricRolls.find((r) => r.id === 'roll-002')!,
      status: 'dikirim_ke_supplier',
      sjReturId: sj.id,
    };
    expect(describeFabricRollState(rollReturned, state.spks, [sj])).toContain('SJR-ALR-0001');
  });

  it('F-G9: correct_roll_price updates confirmed price, writes correction note & audit, keeps Rp 0 drift', () => {
    const state = createInitialAloraState();
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;
    const targetRoll = state.fabricRolls.find((r) => r.id === 'roll-001')!;
    const stockRoll = state.fabricRolls.find((r) => r.id === 'roll-003')!;

    const blocked = applyAdminAndPayrollHelpers(state, gudang, {
      kind: 'correct_roll_price',
      rollIds: [targetRoll.id],
      newPricePerYardRp: 25000,
      reason: 'Revisi faktur',
    });
    expect(blocked.ok).toBe(false);

    const corrected = applyAdminAndPayrollHelpers(state, finance, {
      kind: 'correct_roll_price',
      rollIds: [targetRoll.id, stockRoll.id],
      newPricePerYardRp: 25000,
      reason: 'Revisi faktur supplier',
    });
    expect(corrected.ok).toBe(true);
    const nextState = corrected.data!.next;
    const updatedRoll = nextState.fabricRolls.find((r) => r.id === targetRoll.id)!;
    expect(updatedRoll.pricePerYardRp).toBe(25000);
    expect(updatedRoll.priceStatus).toBe('confirmed');
    expect(updatedRoll.priceCorrectionNote).toContain('->');
    expect(updatedRoll.priceCorrectionNote).toContain('Revisi faktur supplier');
    expect(nextState.auditLogs[0].actionCode).toBe('CORRECT_ROLL_PRICE');

    const valuation = calculateFactoryValuation({
      models: nextState.models,
      motifs: nextState.fabricMotifs,
      rolls: nextState.fabricRolls,
      spks: nextState.spks,
      spkMotifs: nextState.spkMotifs,
      qcInspections: nextState.qcInspections,
      fgBatches: nextState.fgBatches,
      outboundLogs: nextState.outboundLogs,
      customerReturns: nextState.customerReturns,
      inventoryItems: nextState.inventoryItems,
      inventoryTransactions: nextState.inventoryTransactions,
      pieceRateLedger: nextState.pieceRateLedger,
      wasteLogs: nextState.wasteLogs,
    });
    expect(Math.abs(valuation.conservationDriftExactRp)).toBeLessThan(1e-6);
    expect(Math.round(valuation.conservationDriftExactRp)).toBe(0);
    expect(valuation.totalSpkInputsExactRp).toBeCloseTo(valuation.totalSpkAccountedExactRp, 6);
  });

  it('F-G11: resolveRepeatOrderMotif strictly requires matching fabricTypeId + motifName + colorVariant', () => {
    const state = createInitialAloraState();

    // Same fabricTypeId + motifName + colorVariant with active stock -> continue existing code
    const sameTrio = resolveRepeatOrderMotif({
      fabricTypeId: 'ft-rayon-twill',
      motifName: 'Polkadot Klasik',
      colorVariant: 'Deep Navy',
      fabricTypeCode: 'RTWL',
      incomingRollCount: 2,
      existingMotifs: state.fabricMotifs,
      existingRolls: state.fabricRolls,
    });
    expect(sameTrio.mode).toBe('continue_existing_code');
    expect(sameTrio.motifCode).toBe('MTF-RTWL-001');
    expect(sameTrio.hasActiveMatch).toBe(true);

    // Different colorVariant -> MUST create new motif code
    const diffColor = resolveRepeatOrderMotif({
      fabricTypeId: 'ft-rayon-twill',
      motifName: 'Polkadot Klasik',
      colorVariant: 'Maroon',
      fabricTypeCode: 'RTWL',
      incomingRollCount: 2,
      existingMotifs: state.fabricMotifs,
      existingRolls: state.fabricRolls,
    });
    expect(diffColor.mode).toBe('new_motif_code');
    expect(diffColor.motifCode).not.toBe('MTF-RTWL-001');

    // Different fabricTypeId -> MUST create new motif code
    const diffFabricType = resolveRepeatOrderMotif({
      fabricTypeId: 'ft-poplin',
      motifName: 'Polkadot Klasik',
      colorVariant: 'Deep Navy',
      fabricTypeCode: 'PPLN',
      incomingRollCount: 2,
      existingMotifs: state.fabricMotifs,
      existingRolls: state.fabricRolls,
    });
    expect(diffFabricType.mode).toBe('new_motif_code');
    expect(diffFabricType.motifCode).toMatch(/^MTF-PPLN-/);
  });
});
