import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { UserRoleAccessTable } from '../../features/auth/UserRoleAccessTable';
import { SjReturDesktopTable } from '../../features/gudang-kain/FabricReturDesktopTables';
import { SjReturMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import {
  SettleReturModal,
  SuratJalanReturPrintModal,
} from '../../features/gudang-kain/SuratJalanReturPrintModal';
import {
  applyCreateSuratJalanRetur,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserProfile, UserRole } from '../../types';
import { ROLE_PERMISSIONS, canViewFinancials, hasRoleCapability } from '../../utils/formatters';
import { calculateFactoryValuation, getReconciledAssetDisplayBuckets } from '../valuationEngine';

interface NodeFsModule {
  readFileSync(filePath: string, encoding: 'utf8'): string;
}
interface NodePathModule {
  dirname(filePath: string): string;
  resolve(...segments: string[]): string;
}
interface NodeUrlModule {
  fileURLToPath(url: string): string;
}

async function importNodeBuiltin<T>(specifier: string): Promise<T> {
  const mod: unknown = await import(/* @vite-ignore */ specifier);
  return mod as T;
}

function renderWithStoreUser(
  dataset: AloraDataset,
  user: UserProfile,
  element: React.ReactElement
): string {
  const store = new Map<string, string>([
    ['alora_garment_sim_v1', JSON.stringify(dataset)],
    ['alora_garment_user_v1', user.id],
  ]);
  const fakeStorage = {
    get length() { return store.size; },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: fakeStorage },
    configurable: true,
    writable: true,
  });
  return renderToStaticMarkup(React.createElement(AloraStoreProvider, null, element));
}

function evalValuation(state: AloraDataset) {
  const report = calculateFactoryValuation({
    models: state.models, motifs: state.fabricMotifs, rolls: state.fabricRolls,
    suratJalanReturs: state.suratJalanReturs,
    spks: state.spks, spkMotifs: state.spkMotifs, qcInspections: state.qcInspections,
    fgBatches: state.fgBatches, outboundLogs: state.outboundLogs, customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems, inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger, wasteLogs: state.wasteLogs,
  });
  return { report, buckets: getReconciledAssetDisplayBuckets(report) };
}

describe('Paket Tindak Lanjut PT Putaran A-2 — Two-Stage Selesai Retur (PT-6) & Pure Seed User Names', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('PT-6 Happy Path: SJ starts at karantina_retur -> Stage 1 Gudang (Selesai Dikirim) -> Stage 2 Finance (Selesai Penyelesaian) -> Selesai Retur with Rp 0 drift', () => {
    const state0 = createInitialAloraState();
    const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
    const finance = state0.users.find((u) => u.role === 'admin_finance')!;

    // 1. Create SJ: starts at karantina_retur, shippedAt empty, roll stays karantina_retur with sjReturId linked
    const created = applyCreateSuratJalanRetur(state0, gudang, {
      supplierName: 'PT Tekstil Bandung Jaya',
      rollIds: ['roll-002'],
      notes: 'Retur 80 yard belang tengah roll',
    });
    expect(created.ok).toBe(true);
    const sj0 = created.data!.sj;
    expect(sj0.status).toBe('karantina_retur');
    expect(sj0.settlementType).toBe('pending');
    expect(sj0.settlementAmountRp).toBe(0);
    expect(sj0.shippedAt).toBeUndefined();
    expect(sj0.shippedBy).toBeUndefined();
    expect(sj0.settledAt).toBeUndefined();
    expect(sj0.settledBy).toBeUndefined();

    const stateAfterCreate = created.data!.next;
    const rollAfterCreate = stateAfterCreate.fabricRolls.find((r) => r.id === 'roll-002')!;
    expect(rollAfterCreate.status).toBe('karantina_retur');
    expect(rollAfterCreate.sjReturId).toBe(sj0.id);

    // Duplicate SJ creation on already-linked roll is blocked
    expect(
      applyCreateSuratJalanRetur(stateAfterCreate, gudang, {
        supplierName: 'PT Tekstil Bandung Jaya',
        rollIds: ['roll-002'],
      }).ok
    ).toBe(false);

    const valCreate = evalValuation(stateAfterCreate);
    expect(valCreate.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(valCreate.report.conservationDriftExactRp)).toBe(0);

    // 2. Stage 1 — Admin Gudang: Selesai Dikirim (karantina_retur -> dikirim_ke_supplier)
    const stage1 = applyUpdateSuratJalanStatus(stateAfterCreate, gudang, {
      sjId: sj0.id,
      status: 'dikirim_ke_supplier',
    });
    expect(stage1.ok).toBe(true);
    const stateAfterStage1 = stage1.data!;
    const sj1 = stateAfterStage1.suratJalanReturs.find((s) => s.id === sj0.id)!;
    expect(sj1.status).toBe('dikirim_ke_supplier');
    expect(sj1.shippedAt).toBeTruthy();
    expect(sj1.shippedBy).toBe('Dedi Kurniawan');
    expect(sj1.settledAt).toBeUndefined();
    expect(sj1.settledBy).toBeUndefined();
    expect(stateAfterStage1.fabricRolls.find((r) => r.id === 'roll-002')!.status).toBe('dikirim_ke_supplier');
    expect(stateAfterStage1.auditLogs[0].actionCode).toBe('SJ_RETUR_SHIPPED');
    expect(stateAfterStage1.auditLogs[0].actorName).toBe('Dedi Kurniawan');

    const valStage1 = evalValuation(stateAfterStage1);
    expect(valStage1.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(Math.abs(valStage1.report.conservationDriftExactRp)).toBe(0);

    // 3a. Stage 2 Physical Close ('no_settlement' -> Rp 0)
    const stage2Physical = applyUpdateSuratJalanStatus(stateAfterStage1, finance, {
      sjId: sj0.id, status: 'selesai_retur', settlementType: 'no_settlement', settlementAmountRp: 0,
    });
    expect(stage2Physical.ok).toBe(true);
    expect(stage2Physical.data!.suratJalanReturs.find((s) => s.id === sj0.id)).toMatchObject({
      settlementType: 'no_settlement', settlementAmountRp: 0,
    });

    // 3b. Stage 2 Refund Cash-In ('refund' -> supplierRefundReceivedRp)
    const stage2 = applyUpdateSuratJalanStatus(stateAfterStage1, finance, {
      sjId: sj0.id, status: 'selesai_retur', settlementType: 'refund', settlementAmountRp: 1_760_000,
    });
    expect(stage2.ok).toBe(true);
    const stateAfterStage2 = stage2.data!;
    const sj2 = stateAfterStage2.suratJalanReturs.find((s) => s.id === sj0.id)!;
    expect(sj2.status).toBe('selesai_retur');
    expect(sj2.settlementType).toBe('refund');
    expect(sj2.settlementAmountRp).toBe(1_760_000);
    expect(sj2.shippedBy).toBe('Dedi Kurniawan');
    expect(sj2.settledAt).toBeTruthy();
    expect(sj2.settledBy).toBe('Rina Rahmawati');
    expect(stateAfterStage2.fabricRolls.find((r) => r.id === 'roll-002')!.status).toBe('selesai_retur');
    expect(stateAfterStage2.auditLogs[0].actionCode).toBe('SJ_RETUR_SETTLED');
    expect(stateAfterStage2.auditLogs[0].actorName).toBe('Rina Rahmawati');

    const valStage2 = evalValuation(stateAfterStage2);
    expect(valStage2.buckets.totalFactoryAssetRp).toBe(18_074_200);
    expect(valStage2.report.supplierRefundReceivedRp).toBe(1_760_000);
    expect(Math.abs(valStage2.report.conservationDriftExactRp)).toBe(0);
  });

  it('PT-6 Store Rejections: enforces Gudang -> Finance order, blocks wrong roles on both stages, and rejects pending/invalid settlement', () => {
    const state0 = createInitialAloraState();
    const owner = state0.users.find((u) => u.role === 'owner')!;
    const finance = state0.users.find((u) => u.role === 'admin_finance')!;
    const koord = state0.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = state0.users.find((u) => u.role === 'admin_produksi')!;
    const inventory = state0.users.find((u) => u.role === 'admin_inventory')!;

    const created = applyCreateSuratJalanRetur(state0, gudang, {
      supplierName: 'PT Tekstil Bandung Jaya',
      rollIds: ['roll-002'],
    });
    const sjId = created.data!.sj.id;
    const atStage0 = created.data!.next;

    // Order rejection: Finance cannot jump to Stage 2 before Stage 1
    expect(
      applyUpdateSuratJalanStatus(atStage0, finance, {
        sjId, status: 'selesai_retur', settlementType: 'no_settlement', settlementAmountRp: 0,
      }).ok
    ).toBe(false);

    // Wrong-role rejections on Stage 1
    for (const wrong of [null, finance, owner, koord, produksi, inventory]) {
      expect(applyUpdateSuratJalanStatus(atStage0, wrong, { sjId, status: 'dikirim_ke_supplier' }).ok).toBe(false);
    }

    // Delegated extraCapabilities: ['admin_gudang'] can complete Stage 1
    const delegatedGudang: UserProfile = { ...koord, extraCapabilities: ['admin_gudang'] };
    expect(applyUpdateSuratJalanStatus(atStage0, delegatedGudang, { sjId, status: 'dikirim_ke_supplier' }).ok).toBe(true);

    const atStage1 = applyUpdateSuratJalanStatus(atStage0, gudang, { sjId, status: 'dikirim_ke_supplier' }).data!;

    // Duplicate Stage 1 rejected
    expect(applyUpdateSuratJalanStatus(atStage1, gudang, { sjId, status: 'dikirim_ke_supplier' }).ok).toBe(false);

    // Wrong-role rejections on Stage 2 (including Admin Gudang & Owner!)
    for (const wrong of [null, gudang, owner, koord, produksi, inventory]) {
      expect(
        applyUpdateSuratJalanStatus(atStage1, wrong, {
          sjId, status: 'selesai_retur', settlementType: 'refund', settlementAmountRp: 1_760_000,
        }).ok
      ).toBe(false);
    }

    // Settlement rejections for Finance on Stage 2
    expect(applyUpdateSuratJalanStatus(atStage1, finance, { sjId, status: 'selesai_retur' }).ok).toBe(false);
    expect(applyUpdateSuratJalanStatus(atStage1, finance, { sjId, status: 'selesai_retur', settlementType: 'pending', settlementAmountRp: 1_760_000 }).ok).toBe(false);
    expect(applyUpdateSuratJalanStatus(atStage1, finance, { sjId, status: 'selesai_retur', settlementType: 'refund' }).ok).toBe(false);
    expect(applyUpdateSuratJalanStatus(atStage1, finance, { sjId, status: 'selesai_retur', settlementType: 'refund', settlementAmountRp: 0 }).ok).toBe(false);
  });

  it('PT-6 UI SSR: renders per-stage chips across all 3 states, gates Selesai Dikirim to Gudang & Selesai Penyelesaian to Finance, and updates A4 print', () => {
    const state0 = createInitialAloraState();
    const owner = state0.users.find((u) => u.role === 'owner')!;
    const finance = state0.users.find((u) => u.role === 'admin_finance')!;
    const koord = state0.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
    const motifMap = new Map(state0.fabricMotifs.map((m) => [m.id, m]));

    const created = applyCreateSuratJalanRetur(state0, gudang, {
      supplierName: 'PT Tekstil Bandung Jaya',
      rollIds: ['roll-002'],
    });
    const sjId = created.data!.sj.id;
    const st0 = created.data!.next;
    const st1 = applyUpdateSuratJalanStatus(st0, gudang, { sjId, status: 'dikirim_ke_supplier' }).data!;
    const st2 = applyUpdateSuratJalanStatus(st1, finance, {
      sjId, status: 'selesai_retur', settlementType: 'credit_note', settlementAmountRp: 1_760_000,
    }).data!;

    const renderTables = (ds: AloraDataset, actor: UserProfile) => {
      const canWrite = hasRoleCapability(actor, 'admin_gudang');
      const canSettle = hasRoleCapability(actor, 'admin_finance');
      const props = {
        suratJalans: ds.suratJalanReturs, fabricRolls: ds.fabricRolls, motifMap,
        canWrite, canSettle, showFinancials: canViewFinancials(actor), currentUser: actor,
        onPrint: () => undefined, onShip: () => undefined, onSettle: () => undefined,
      };
      return {
        desktop: renderToStaticMarkup(React.createElement(SjReturDesktopTable, props)),
        mobile: renderToStaticMarkup(React.createElement(SjReturMobileList, props)),
      };
    };

    // Stage 0 (awaiting Gudang shipment)
    const gudangS0 = renderTables(st0, gudang);
    expect(gudangS0.desktop).toContain('Gudang: Belum Dikirim');
    expect(gudangS0.desktop).toContain('Finance: Menunggu');
    expect(gudangS0.desktop).toContain('Selesai Dikirim');
    expect(gudangS0.desktop).not.toContain('Selesai Penyelesaian');
    expect(gudangS0.mobile).toContain('Selesai Dikirim');

    const finS0 = renderTables(st0, finance);
    expect(finS0.desktop).not.toContain('Selesai Dikirim');
    expect(finS0.desktop).not.toContain('Selesai Penyelesaian');

    // Stage 1 (shipped by Gudang, awaiting Finance settlement)
    const finS1 = renderTables(st1, finance);
    expect(finS1.desktop).toContain('Gudang: Selesai Dikirim');
    expect(finS1.desktop).toContain('Dedi Kurniawan');
    expect(finS1.desktop).toContain('Finance: Menunggu');
    expect(finS1.desktop).toContain('Selesai Penyelesaian');
    expect(finS1.desktop).not.toContain('>Selesai Dikirim<');
    expect(finS1.mobile).toContain('Selesai Penyelesaian');

    const gudangS1 = renderTables(st1, gudang);
    expect(gudangS1.desktop).not.toContain('Selesai Penyelesaian');
    expect(gudangS1.desktop).not.toContain('>Selesai Dikirim<');

    const ownerS1 = renderTables(st1, owner);
    expect(ownerS1.desktop).toContain('Gudang: Selesai Dikirim');
    expect(ownerS1.desktop).not.toContain('Selesai Penyelesaian');

    const koordS1 = renderTables(st1, koord);
    expect(koordS1.desktop).toContain('Gudang: Selesai Dikirim');
    expect(koordS1.desktop).not.toContain('>Aksi</th>');

    // SettleReturModal defaults to physical close ('no_settlement') without initial claim or replacement reconciliation
    const settleModalHtml = renderToStaticMarkup(
      React.createElement(SettleReturModal, {
        target: st1.suratJalanReturs[0], onConfirm: () => undefined, onClose: () => undefined,
      })
    );
    expect(settleModalHtml).toContain('Tutup Dokumen Fisik (Tanpa Refund, Barang Baru via Penerimaan Kain Normal)');
    expect(settleModalHtml).toContain('Penerimaan Kain di Gudang Kain');
    expect(settleModalHtml).not.toContain('Nilai klaim awal Surat Jalan');
    expect(settleModalHtml).not.toContain('Ganti Roll Baru');

    // Stage 2 completed + A4 Print reflects both stages truthfully
    const ownerS2 = renderTables(st2, owner);
    expect(ownerS2.desktop).toContain('Gudang: Selesai Dikirim');
    expect(ownerS2.desktop).toContain('Finance: Selesai Penyelesaian');
    expect(ownerS2.desktop).toContain('Rina Rahmawati');
    expect(ownerS2.desktop).toContain('Selesai Retur');

    const sjDone = st2.suratJalanReturs[0];
    const printDoneHtml = renderWithStoreUser(
      st2, owner,
      React.createElement(SuratJalanReturPrintModal, {
        sj: sjDone, rolls: st2.fabricRolls.filter((r) => sjDone.rollIds.includes(r.id)),
        motifMap, actorName: owner.fullName, isWarehouseActor: false, onClose: () => undefined,
      })
    );
    expect(printDoneHtml).toContain('Dedi Kurniawan');
    expect(printDoneHtml).toContain('Rina Rahmawati');
    expect(printDoneHtml).not.toContain('Pak Salas');
  });

  it('Item B + Schema Parity: seed users have pure person names without role text while preserving ROLE_PERMISSIONS & schema columns', async () => {
    const seed = createInitialAloraState();
    const expectedUsers: Array<{ username: string; fullName: string; role: UserRole }> = [
      { username: 'salas', fullName: 'Pak Salas', role: 'owner' },
      { username: 'finance', fullName: 'Rina Rahmawati', role: 'admin_finance' },
      { username: 'amin', fullName: 'Pak Amin', role: 'koordinator_produksi' },
      { username: 'gudang', fullName: 'Dedi Kurniawan', role: 'admin_gudang' },
      { username: 'produksi', fullName: 'Sinta Permata', role: 'admin_produksi' },
      { username: 'inventory', fullName: 'Hendra Wijaya', role: 'admin_inventory' },
    ];

    expect(
      seed.users.map((u) => ({ username: u.username, fullName: u.fullName, role: u.role }))
    ).toEqual(expectedUsers);

    for (const u of seed.users) {
      expect(u.fullName).not.toContain('(');
      expect(u.fullName).not.toContain(')');
    }
    for (const spk of seed.spks) expect(spk.createdBy).not.toContain('(');
    for (const log of seed.auditLogs) expect(log.actorName).not.toContain('(');

    // ROLE_PERMISSIONS display labels are PURE job titles: a person's name
    // may only ever come from the user record's own fullName field (G's
    // standing decision). Regression guard for the mixed-label bug verified
    // live 2026-12-07, where 'Owner (Pak Salas)' / 'Koordinator Produksi
    // (Pak Amin)' leaked into the Jabatan Utama column and header chip.
    expect(ROLE_PERMISSIONS.owner.label).toBe('Owner');
    expect(ROLE_PERMISSIONS.koordinator_produksi.label).toBe('Koordinator Produksi');
    for (const spec of Object.values(ROLE_PERMISSIONS)) {
      expect(spec.label).not.toContain('(');
      expect(spec.label).not.toContain(')');
      expect(spec.shortBadge).not.toContain('(');
      expect(spec.shortBadge).not.toContain(')');
      for (const u of seed.users) {
        expect(spec.label).not.toContain(u.fullName);
        expect(spec.shortBadge).not.toContain(u.fullName);
      }
    }

    const tableHtml = renderToStaticMarkup(
      React.createElement(UserRoleAccessTable, {
        users: seed.users,
        currentUser: seed.users[0],
        companySettings: seed.companySettings,
        onUpdateUser: () => ({ ok: true, message: 'ok' }),
        onCreateUser: () => ({ ok: false, message: 'noop' }),
        onUpdateIdentity: () => ({ ok: false, message: 'noop' }),
        onResetPin: () => ({ ok: true, message: 'ok' }),
        onFeedback: () => undefined,
      })
    );
    expect(tableHtml).toContain('>Rina Rahmawati</div>');
    expect(tableHtml).toContain('>Dedi Kurniawan</div>');
    expect(tableHtml).not.toContain('Rina Rahmawati (Finance)');
    expect(tableHtml).not.toContain('Dedi Kurniawan (Admin Gudang)');
    expect(tableHtml).not.toContain('Owner (Pak Salas)');
    expect(tableHtml).not.toContain('Koordinator Produksi (Pak Amin)');

    const [fs, path, url] = await Promise.all([
      importNodeBuiltin<NodeFsModule>('node:fs'),
      importNodeBuiltin<NodePathModule>('node:path'),
      importNodeBuiltin<NodeUrlModule>('node:url'),
    ]);
    const repoRoot = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '../../..');
    const sql = fs.readFileSync(path.resolve(repoRoot, 'supabase/schema.sql'), 'utf8');
    expect(sql).toContain('shipped_by TEXT');
    expect(sql).toContain('settled_by TEXT');
    expect(sql).toContain('CREATE POLICY sj_retur_write ON public.surat_jalan_retur');
  });
});
