import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBlankAloraState, createInitialAloraState, createRichDemoAloraState, RICH_DEMO_TOTAL_ASSET_RP, RICH_DEMO_TOTAL_CUT_PCS,
} from '../../data/seedIndex';
import { InventoryActionModal } from '../../features/aksesoris/InventoryActionModal';
import { LoginPage } from '../../features/auth/LoginPage';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import { INACTIVE_SESSION_LOGOUT_MESSAGE, resolveActiveSessionGuard } from '../../store/authSessionHelpers';
import { applyAddInventoryItem, applyEditInventoryItem, applyInventoryTransaction } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import { applySaveCuttingBreakdown, applyWasteAndPermakHelpers } from '../../store/spkAndSewingActions';
import { SESSION_USER_KEY, STORAGE_KEY } from '../../store/storeHydration';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import { getEffectiveAllowedTabs } from '../../utils/formatters';
import {
  allocateNextFgBatchQr, allocateNextFgUnitQrs, allocateNextRollQrs, allocateNextSequentialCode,
  buildQcDraftIdempotencyKey, createCollisionSafeNonce, createUniqueEntityId,
} from '../../utils/idGenerator';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

function setMemoryWindow(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  Object.defineProperty(globalThis, 'window', {
    value: {
      localStorage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => { map.set(k, v); },
        removeItem: (k: string) => { map.delete(k); },
        clear: () => { map.clear(); },
        key: (idx: number) => Array.from(map.keys())[idx] ?? null,
        get length() { return map.size; },
      },
      scrollTo: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
    configurable: true,
    writable: true,
  });
}

function evalValuation(d: AloraDataset) {
  const report = calculateFactoryValuation({
    models: d.models, motifs: d.fabricMotifs, rolls: d.fabricRolls, suratJalanReturs: d.suratJalanReturs,
    spks: d.spks, spkMotifs: d.spkMotifs, qcInspections: d.qcInspections, fgBatches: d.fgBatches,
    outboundLogs: d.outboundLogs, customerReturns: d.customerReturns, inventoryItems: d.inventoryItems,
    inventoryTransactions: d.inventoryTransactions, pieceRateLedger: d.pieceRateLedger, wasteLogs: d.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

describe('Batch 1 — Security, Accessory Price Privacy, QC Draft Nonce & QR/ID Collision Safety', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  describe('1. Inactive Account Session Block & Auto-Logout on Sync', () => {
    it('returns empty allowed tabs for inactive users regardless of role or extraCapabilities', () => {
      const seed = createInitialAloraState();
      for (const user of seed.users) {
        const inactive = { ...user, isActive: false, extraCapabilities: ['admin_finance' as const] };
        expect(getEffectiveAllowedTabs(inactive, true)).toEqual([]);
        expect(getEffectiveAllowedTabs(inactive, false)).toEqual([]);
      }
    });

    it('blocks persisted inactive sessions on boot and evicts active sessions immediately when deactivated on remote sync', () => {
      const seed = createInitialAloraState();
      const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;

      const activeCheck = resolveActiveSessionGuard({ currentUserId: gudang.id, users: seed.users, isCloudLedgerActive: true, cloudStatus: 'synced' });
      expect(activeCheck.activeUser?.id).toBe(gudang.id);
      expect(activeCheck.shouldEvictSession).toBe(false);

      const syncedUsers = seed.users.map((u) => (u.id === gudang.id ? { ...u, isActive: false } : u));
      const deactivatedCheck = resolveActiveSessionGuard({ currentUserId: gudang.id, users: syncedUsers, isCloudLedgerActive: true, cloudStatus: 'synced' });
      expect(deactivatedCheck.activeUser).toBeNull();
      expect(deactivatedCheck.shouldEvictSession).toBe(true);
      expect(deactivatedCheck.logoutNotice).toBe(INACTIVE_SESSION_LOGOUT_MESSAGE);

      // Unseeded cloud user during brief initial boot stays blocked (activeUser=null) without premature eviction
      const bootingCustom = resolveActiveSessionGuard({ currentUserId: 'usr-custom-cloud', users: seed.users, isCloudLedgerActive: true, cloudStatus: 'booting' });
      expect(bootingCustom.activeUser).toBeNull();
      expect(bootingCustom.shouldEvictSession).toBe(false);

      const missingAfterSync = resolveActiveSessionGuard({ currentUserId: 'usr-custom-cloud', users: seed.users, isCloudLedgerActive: true, cloudStatus: 'synced' });
      expect(missingAfterSync.activeUser).toBeNull();
      expect(missingAfterSync.shouldEvictSession).toBe(true);
    });

    it('surfaces deactivation notice on LoginPage when localStorage holds an inactive session user', () => {
      const seed = createInitialAloraState();
      const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
      const deactivated: AloraDataset = {
        ...seed,
        users: seed.users.map((u) => (u.id === produksi.id ? { ...u, isActive: false } : u)),
      };
      setMemoryWindow({ [STORAGE_KEY]: JSON.stringify(deactivated), [SESSION_USER_KEY]: produksi.id });

      const html = renderToStaticMarkup(
        React.createElement(AloraStoreProvider, {
          demoLedgerTransport: null,
          auditRpcTransport: null,
          children: React.createElement(LoginPage),
        })
      );
      expect(html).toContain(INACTIVE_SESSION_LOGOUT_MESSAGE);
      expect(html).toContain('role="alert"');
    });
  });

  describe('2. Accessory Purchase Price Privacy (UI + Store Guard) & Owner Delegation Preservation', () => {
    it('masks purchase price inputs in edit_item, add_item, and stock-in modals for non-finance users while showing for delegated Owner', () => {
      const seed = createInitialAloraState();
      const jarum = seed.inventoryItems.find((i) => i.skuCode === 'SPR-JRM-DB1')!;
      const invUser = seed.users.find((u) => u.role === 'admin_inventory')!;
      const renderModal = (dataset: AloraDataset, userId: string, modal: React.ComponentProps<typeof InventoryActionModal>['modal']) => {
        setMemoryWindow({ [STORAGE_KEY]: JSON.stringify(dataset), [SESSION_USER_KEY]: userId });
        return renderToStaticMarkup(
          React.createElement(AloraStoreProvider, {
            demoLedgerTransport: null,
            auditRpcTransport: null,
            children: React.createElement(InventoryActionModal, { modal, onNotify: () => undefined, onClose: () => undefined }),
          })
        );
      };

      const nonFinEdit = renderModal(seed, invUser.id, { kind: 'edit_item', item: jarum });
      expect(nonFinEdit).not.toContain('id="inv-unit-price"');
      expect(nonFinEdit).not.toContain('Harga Beli / Satuan');
      expect(nonFinEdit).not.toContain('24.000');
      expect(nonFinEdit).not.toContain('24000');

      expect(renderModal(seed, invUser.id, { kind: 'add_item' })).not.toContain('id="inv-unit-price"');
      const nonFinIn = renderModal(seed, invUser.id, { kind: 'tx', txType: 'in', item: jarum });
      expect(nonFinIn).not.toContain('id="inv-tx-unit-price"');

      // Owner delegation absolute: Owner + admin_inventory retains full price visibility & edit
      const owner = seed.users.find((u) => u.role === 'owner')!;
      const delegated: AloraDataset = {
        ...seed,
        users: seed.users.map((u) => (u.id === owner.id ? { ...u, extraCapabilities: ['admin_inventory'] } : u)),
      };
      expect(renderModal(delegated, owner.id, { kind: 'edit_item', item: jarum })).toContain('id="inv-unit-price"');
      expect(renderModal(delegated, owner.id, { kind: 'tx', txType: 'in', item: jarum })).toContain('id="inv-tx-unit-price"');
    });

    it('prevents non-finance edits or stock-in from resetting or overwriting unitPriceRp while allowing delegated Owner edits', () => {
      const seed = createInitialAloraState();
      const invUser = seed.users.find((u) => u.role === 'admin_inventory')!;
      const owner = seed.users.find((u) => u.role === 'owner')!;
      const delegatedOwner = { ...owner, extraCapabilities: ['admin_inventory' as const] };
      const kancing = seed.inventoryItems.find((i) => i.skuCode === 'ACC-KNC-14')!;
      expect(kancing.unitPriceRp).toBe(150);

      const attemptZero = applyEditInventoryItem(seed, invUser, {
        itemId: kancing.id, skuCode: kancing.skuCode, name: `${kancing.name} (Edit)`,
        category: kancing.category, unit: kancing.unit, minStock: kancing.minStock, unitPriceRp: 0,
      });
      expect(attemptZero.ok).toBe(true);
      expect(attemptZero.data!.item.unitPriceRp).toBe(150);
      const val = evalValuation(attemptZero.data!.next);
      expect(val.buckets.totalFactoryAssetRp).toBe(18_074_200);
      expect(val.report.conservationDriftExactRp).toBe(0);

      const nonFinTx = applyInventoryTransaction(seed, invUser, { itemId: kancing.id, txType: 'in', qty: 10, unitPriceRp: 999_999 });
      expect(nonFinTx.ok).toBe(true);
      expect(nonFinTx.data!.inventoryItems.find((i) => i.id === kancing.id)?.unitPriceRp).toBe(150);
      expect(nonFinTx.data!.inventoryTransactions[0]?.unitPriceRp).toBe(150);

      const nonFinAdd = applyAddInventoryItem(seed, { skuCode: 'ACC-BARU-01', name: 'Kancing Baru', category: 'aksesoris', unit: 'pcs', minStock: 50, unitPriceRp: 750 }, invUser);
      expect(nonFinAdd.ok).toBe(true);
      expect(nonFinAdd.data!.item.unitPriceRp).toBe(0);

      const ownerEdit = applyEditInventoryItem(seed, delegatedOwner, {
        itemId: kancing.id, skuCode: kancing.skuCode, name: kancing.name,
        category: kancing.category, unit: kancing.unit, minStock: kancing.minStock, unitPriceRp: 225,
      });
      expect(ownerEdit.ok).toBe(true);
      expect(ownerEdit.data!.item.unitPriceRp).toBe(225);
    });
  });

  describe('3. QC Draft Morning & Evening Key Collision Safety', () => {
    it('generates unique session nonces across remounts and preserves same-draft duplicate blocking', () => {
      const kaya = createRichDemoAloraState();
      const produksi = kaya.users.find((u) => u.role === 'admin_produksi')!;
      // spk-kaya-006 / sew-k10 has uninspected pcs available for partial morning + evening QC
      const sa = kaya.sewingAssignments.find((s) => s.id === 'sew-k10') ?? kaya.sewingAssignments[0];

      vi.spyOn(Date, 'now').mockReturnValue(1_765_000_000_000);
      const keys = new Set<string>();
      for (let i = 0; i < 500; i++) keys.add(buildQcDraftIdempotencyKey(sa.id, createCollisionSafeNonce()));
      expect(keys.size).toBe(500);

      const morningKey = buildQcDraftIdempotencyKey(sa.id, createCollisionSafeNonce());
      const eveningKey = buildQcDraftIdempotencyKey(sa.id, createCollisionSafeNonce());
      expect(morningKey).not.toBe(eveningKey);

      const morning = applyRecordQcInspection(kaya, produksi, {
        sewingAssignmentId: sa.id, passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0,
        permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, idempotencyKey: morningKey,
      });
      if (morning.ok) {
        const dup = applyRecordQcInspection(morning.data!.next, produksi, {
          sewingAssignmentId: sa.id, passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0,
          permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, idempotencyKey: morningKey,
        });
        expect(dup.ok).toBe(false);
        expect(dup.message).toContain('cegah simpan ganda');

        const evening = applyRecordQcInspection(morning.data!.next, produksi, {
          sewingAssignmentId: sa.id, passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0,
          permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0, idempotencyKey: eveningKey,
        });
        expect(evening.ok).toBe(true);
      }
    });
  });

  describe('4. QR Batch/Unit Sequence & Random Entity ID Collision Safety + Baseline Invariance', () => {
    it('allocates monotonic collision-free batch, unit, roll & doc codes <= 18 chars', () => {
      const kaya = createRichDemoAloraState();
      const ringkas = createInitialAloraState();
      const blank = createBlankAloraState();

      expect(allocateNextFgBatchQr(blank.fgBatches).batchQr).toBe('ALR-B-00101');
      expect(allocateNextFgBatchQr(ringkas.fgBatches).batchQr).toBe('ALR-B-00103');
      const nextKaya = allocateNextFgBatchQr(kaya.fgBatches);
      expect(nextKaya.batchQr).toBe('ALR-B-00218');
      expect(nextKaya.batchQr.length).toBeLessThanOrEqual(18);
      expect(allocateNextFgBatchQr([...kaya.fgBatches, { batchQr: 'ALR-B-00218' }]).batchQr).toBe('ALR-B-00219');

      const unitQrs = allocateNextFgUnitQrs(kaya.fgUnits, nextKaya.seq, 10);
      expect(new Set(unitQrs).size).toBe(10);
      for (const uqr of unitQrs) {
        expect(uqr.length).toBeLessThanOrEqual(18);
        expect(kaya.fgUnits.some((u) => u.unitQr === uqr)).toBe(false);
      }

      const rollQrs = allocateNextRollQrs(kaya.fabricRolls, 5);
      expect(new Set(rollQrs).size).toBe(5);
      expect(rollQrs[0]).toBe('ALR-R-001047');
      expect(allocateNextSequentialCode(['SJR-ALR-0002'], (s) => `SJR-ALR-${String(s).padStart(4, '0')}`, 2).code).toBe('SJR-ALR-0003');
    });

    it('produces zero entity ID collisions across 2,000 synchronous calls and store mutations under frozen Date.now()', () => {
      vi.spyOn(Date, 'now').mockReturnValue(1_765_000_000_000);
      const ids = new Set<string>();
      for (let i = 0; i < 2000; i++) ids.add(createUniqueEntityId('rmtx'));
      expect(ids.size).toBe(2000);

      let state = createInitialAloraState();
      const produksi = state.users.find((u) => u.role === 'admin_produksi')!;
      const owner = state.users.find((u) => u.role === 'owner')!;
      const motifId = state.fabricMotifs[0].id;

      state = applyWasteAndPermakHelpers(state, produksi, { kind: 'permak', motifId, meters: 1.2 }).data!.next;
      state = applyWasteAndPermakHelpers(state, produksi, { kind: 'permak', motifId, meters: 0.8 }).data!.next;
      expect(state.remnantPermakTxs[0].id).not.toBe(state.remnantPermakTxs[1].id);

      state = applyWasteAndPermakHelpers(state, produksi, { kind: 'waste_add', weightKg: 4 }).data!.next;
      state = applyWasteAndPermakHelpers(state, produksi, { kind: 'waste_add', weightKg: 5 }).data!.next;
      expect(state.wasteLogs[0].id).not.toBe(state.wasteLogs[1].id);

      const wrk1 = applyAdminAndPayrollHelpers(state, owner, { kind: 'upsert_worker', workerCode: 'JHT-T1', fullName: 'Penjahit 1', workerType: 'penjahit_internal', mandorGroup: 'A', phone: '0811' });
      const wrk2 = applyAdminAndPayrollHelpers(wrk1.data!.next, owner, { kind: 'upsert_worker', workerCode: 'JHT-T2', fullName: 'Penjahit 2', workerType: 'penjahit_internal', mandorGroup: 'A', phone: '0812' });
      expect(wrk1.data!.worker!.id).not.toBe(wrk2.data!.worker!.id);

      const sm = state.spkMotifs[0];
      const cut1 = applySaveCuttingBreakdown(state, produksi, { spkMotifId: sm.id, sizeCutBreakdown: sm.sizeCutBreakdown, permakMetersAdded: 0.5 });
      const cut2 = applySaveCuttingBreakdown(cut1.data!, produksi, { spkMotifId: sm.id, sizeCutBreakdown: sm.sizeCutBreakdown, permakMetersAdded: 0.5 });
      expect(cut2.data!.remnantPermakTxs[0].id).not.toBe(cut2.data!.remnantPermakTxs[1].id);

      const kaya = createRichDemoAloraState();
      const kayaProd = kaya.users.find((u) => u.role === 'admin_produksi')!;
      const stm1 = applyRecordSteamHandover(kaya, kayaProd, { spkMotifId: 'spkm-k005-champagne', steamedPcs: 2, trackingMode: 'per_pcs', sizeLabel: 'ALL', rackLocation: 'FG-C1' });
      const stm2 = applyRecordSteamHandover(stm1.data!.next, kayaProd, { spkMotifId: 'spkm-k005-champagne', steamedPcs: 2, trackingMode: 'per_pcs', sizeLabel: 'ALL', rackLocation: 'FG-C1' });
      expect(stm1.data!.batch.batchQr).toBe('ALR-B-00218');
      expect(stm2.data!.batch.batchQr).toBe('ALR-B-00219');
      expect(stm1.data!.batch.id).not.toBe(stm2.data!.batch.id);
      const unitIds = [...stm1.data!.units, ...stm2.data!.units].map((u) => u.id);
      const unitQrs = [...stm1.data!.units, ...stm2.data!.units].map((u) => u.unitQr);
      expect(new Set(unitIds).size).toBe(4);
      expect(new Set(unitQrs).size).toBe(4);
    });

    it('preserves canonical Ringkas (Rp 18.074.200 / 150 pcs) and Kaya (Rp 77.145.819 / 445 pcs) Rp 0 drift baselines', () => {
      const ringkas = evalValuation(createInitialAloraState());
      expect(ringkas.buckets.totalFactoryAssetRp).toBe(18_074_200);
      expect(ringkas.report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(150);
      expect(ringkas.report.conservationDriftExactRp).toBe(0);

      const kaya = evalValuation(createRichDemoAloraState());
      expect(kaya.buckets.totalFactoryAssetRp).toBe(RICH_DEMO_TOTAL_ASSET_RP);
      expect(kaya.report.motifBreakdowns.reduce((s, m) => s + m.cutPcs, 0)).toBe(RICH_DEMO_TOTAL_CUT_PCS);
      expect(kaya.report.conservationDriftExactRp).toBe(0);
    });
  });
});
