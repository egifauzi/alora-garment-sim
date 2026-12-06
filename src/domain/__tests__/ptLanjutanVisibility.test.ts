import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { AksesorisPage } from '../../features/aksesoris/AksesorisPage';
import { FgBatchMobileCards } from '../../features/gudang-jadi/FgBatchMobileCards';
import { FgStockDesktopTable } from '../../features/gudang-jadi/FgStockDesktopTable';
import { FgStockScanInTab } from '../../features/gudang-jadi/FgStockScanInTab';
import { SjReturDesktopTable } from '../../features/gudang-kain/FabricReturDesktopTables';
import { SjReturMobileList } from '../../features/gudang-kain/FabricReturMobileCards';
import { FabricScanSpkTab } from '../../features/gudang-kain/FabricScanSpkTab';
import { FabricStockTable } from '../../features/gudang-kain/FabricStockTable';
import { SuratJalanReturPrintModal } from '../../features/gudang-kain/SuratJalanReturPrintModal';
import { ButtoningTrackingTable } from '../../features/produksi-wip/ButtoningTrackingTable';
import { GradeBBatchPrintCard } from '../../features/produksi-wip/GradeBBatchPrintCard';
import { MasterPekerjaModal } from '../../features/produksi-wip/MasterPekerjaModal';
import { SteamBatchHistoryCard } from '../../features/produksi-wip/SteamBatchHistoryCard';
import { applyCreateSuratJalanRetur, applyReceiveFabricRolls } from '../../store/fabricActions';
import { applyInventoryTransaction } from '../../store/inventoryActions';
import { applyRecordQcInspection, applyRecordSteamHandover } from '../../store/qcAndSteamActions';
import {
  applyAssignButtoning,
  applyAssignSewingWork,
  applyCreateMultiMotifSpk,
} from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { UserProfile } from '../../types';
import { canViewFinancials, hasRoleCapability } from '../../utils/formatters';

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

describe('Paket Tindak Lanjut PT Bagian A — Visibility, Monitor Sub-Tabs, SJ Retur A4 & Store Guards', () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true, writable: true });
  });

  it('PT-1 (1/4) Gudang Kain stock: QR print buttons & Label column render ONLY for Admin Gudang + Owner (and delegated extraCapabilities)', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const finance = seed.users.find((u) => u.role === 'admin_finance')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;

    for (const allowed of [gudang, owner]) {
      const html = renderWithStoreUser(
        seed, allowed,
        React.createElement(FabricStockTable, { initialMotifFilter: 'mtf-polka-navy', onPrintRolls: () => undefined })
      );
      expect(html).toContain('QR (1)');
      expect(html).toContain('Cetak QR Motif (1)');
      expect(html).toContain('>Label</th>');
      expect(html).toContain('Cetak QR');
      expect(html).toContain('Label QR');
    }

    for (const blocked of [koord, finance, produksi, inventory]) {
      const html = renderWithStoreUser(
        seed, blocked,
        React.createElement(FabricStockTable, { initialMotifFilter: 'mtf-polka-navy', onPrintRolls: () => undefined })
      );
      expect(html).not.toContain('QR (1)');
      expect(html).not.toContain('Cetak QR Motif');
      expect(html).not.toContain('>Label</th>');
      expect(html).not.toContain('Cetak QR');
      expect(html).not.toContain('Label QR');
      expect(html).toContain('ALR-R-000103');
    }

    const delegatedKoord: UserProfile = { ...koord, extraCapabilities: ['admin_gudang'] };
    const delegatedDataset: AloraDataset = {
      ...seed, users: seed.users.map((u) => (u.id === koord.id ? delegatedKoord : u)),
    };
    const delegatedHtml = renderWithStoreUser(
      delegatedDataset, delegatedKoord,
      React.createElement(FabricStockTable, { initialMotifFilter: 'mtf-polka-navy', onPrintRolls: () => undefined })
    );
    expect(delegatedHtml).toContain('Cetak QR Motif (1)');
    expect(delegatedHtml).toContain('>Label</th>');
  });

  it('PT-1 (2/4 & 3/4) Final QC Grade B & Steam History: QR print buttons & Stiker QR column render ONLY for Admin Produksi + Owner', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const produksi = state.users.find((u) => u.role === 'admin_produksi')!;

    const qcRes = applyRecordQcInspection(state, produksi, {
      sewingAssignmentId: 'sew-002', buttoningAssignmentId: 'btn-002', passedGradeAPcs: 28,
      reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 1, gradeBJahitPcs: 1,
    });
    expect(qcRes.ok).toBe(true);
    state = qcRes.data!.next;

    for (const actor of [produksi, owner, koord]) {
      const canPrint = hasRoleCapability(actor, 'admin_produksi') || hasRoleCapability(actor, 'owner');
      const gradeBHtml = renderToStaticMarkup(
        React.createElement(GradeBBatchPrintCard, {
          canPrintQr: canPrint, spks: state.spks, spkMotifs: state.spkMotifs,
          models: state.models, fabricMotifs: state.fabricMotifs, fgBatches: state.fgBatches,
          onPrintThermalLabels: () => undefined,
        })
      );
      const steamHistHtml = renderToStaticMarkup(
        React.createElement(SteamBatchHistoryCard, {
          canPrintQr: canPrint, spks: state.spks, spkMotifs: state.spkMotifs,
          models: state.models, fabricMotifs: state.fabricMotifs,
          fgBatches: state.fgBatches, fgUnits: state.fgUnits, onPrintLabels: () => undefined,
        })
      );

      if (actor.role === 'koordinator_produksi') {
        expect(gradeBHtml).not.toContain('Cetak QR Grade B');
        expect(gradeBHtml).not.toContain('>Stiker QR</th>');
        expect(gradeBHtml).toContain('Batch Grade B • Obral (1)');
        expect(steamHistHtml).not.toContain('Label QR');
        expect(steamHistHtml).not.toContain('Cetak QR');
        expect(steamHistHtml).not.toContain('>Stiker QR</th>');
        expect(steamHistHtml).toContain('ALR-B-00101');
      } else {
        expect(gradeBHtml).toContain('Cetak QR Grade B');
        expect(gradeBHtml).toContain('>Stiker QR</th>');
        expect(steamHistHtml).toContain('Label QR');
        expect(steamHistHtml).toContain('Cetak QR');
        expect(steamHistHtml).toContain('>Stiker QR</th>');
      }
    }
  });

  it('PT-1 (4/4) Gudang Jadi: 3-state desktop header, QR hidden for Koordinator, Unit detail preserved & zero empty mobile flex wrapper', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const spkMap = new Map(seed.spks.map((s) => [s.id, s]));
    const spkMotifMap = new Map(seed.spkMotifs.map((sm) => [sm.id, sm]));
    const modelMap = new Map(seed.models.map((m) => [m.id, m]));
    const motifMap = new Map(seed.fabricMotifs.map((m) => [m.id, m]));

    const renderFg = (actor: UserProfile) => {
      const canWrite = hasRoleCapability(actor, 'admin_gudang');
      const canPrintQr = canWrite || hasRoleCapability(actor, 'owner');
      const desktop = renderToStaticMarkup(
        React.createElement(FgStockDesktopTable, {
          viewMode: 'ready_stock', batches: seed.fgBatches, fgUnits: seed.fgUnits,
          pendingUnitCountByBatch: new Map(), spkMap, spkMotifMap, modelMap, motifMap,
          canWrite, canPrintQr, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
          onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
        })
      );
      const mobile = renderToStaticMarkup(
        React.createElement(FgBatchMobileCards, {
          batches: seed.fgBatches, fgUnits: seed.fgUnits, spkMap, spkMotifMap, modelMap, motifMap,
          canWrite, canPrintQr, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
          onToggleInspect: () => undefined, onOpenScanIn: () => undefined,
        })
      );
      return { desktop, mobile };
    };

    const gudangFg = renderFg(gudang);
    expect(gudangFg.desktop).toContain('Label QR &amp; Scan Masuk');
    expect(gudangFg.desktop).toContain('Cetak QR');
    expect(gudangFg.desktop).toContain('QR (5)');
    expect(gudangFg.mobile).toContain('Cetak Label');
    expect(gudangFg.mobile).toContain('Label (5)');

    const ownerFg = renderFg(owner);
    expect(ownerFg.desktop).toContain('Label QR &amp; Rincian');
    expect(ownerFg.desktop).toContain('Cetak QR');
    expect(ownerFg.desktop).toContain('QR (5)');
    expect(ownerFg.mobile).toContain('Cetak Label');
    expect(ownerFg.mobile).toContain('Label (5)');

    const koordFg = renderFg(koord);
    expect(koordFg.desktop).toContain('Rincian Unit');
    expect(koordFg.desktop).not.toContain('Label QR');
    expect(koordFg.desktop).not.toContain('Cetak QR');
    expect(koordFg.desktop).not.toContain('QR (5)');
    expect(koordFg.desktop).toContain('<span>Unit</span>');
    expect(koordFg.mobile).not.toContain('Cetak Label');
    expect(koordFg.mobile).not.toContain('Label (5)');
    expect(koordFg.mobile).toContain('<span>Rincian</span>');
    expect(koordFg.mobile).not.toContain('<div class="flex flex-wrap gap-2"></div>');
  });

  it('PT-3: Aksesoris Stock Opname hides duplicate master table for read roles while keeping it for admin_inventory, and scan queues render zero write controls', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;

    for (const reader of [owner, koord]) {
      const opnameHtml = renderWithStoreUser(seed, reader, React.createElement(AksesorisPage, { initialSubTab: 'opname' }));
      expect(opnameHtml).toContain('Riwayat Penyesuaian Stock Opname');
      expect(opnameHtml).not.toContain('Cari benang, kancing, label');
      expect(opnameHtml).not.toContain('Hitung Opname');
    }

    const invOpnameHtml = renderWithStoreUser(seed, inventory, React.createElement(AksesorisPage, { initialSubTab: 'opname' }));
    expect(invOpnameHtml).toContain('Riwayat Penyesuaian Stock Opname');
    expect(invOpnameHtml).toContain('Cari benang, kancing, label');
    expect(invOpnameHtml).toContain('Hitung Opname');

    const scanSpkReadHtml = renderWithStoreUser(seed, koord, React.createElement(FabricScanSpkTab, { canWrite: false, onNotify: () => undefined }));
    expect(scanSpkReadHtml).not.toContain('Scan Masuk ke Rak');
    expect(scanSpkReadHtml).not.toContain('Scan ke SPK');

    const fgScanReadHtml = renderWithStoreUser(
      seed, koord,
      React.createElement(FgStockScanInTab, {
        viewMode: 'scan_in', canWrite: false, canPrintQr: false,
        onNotify: () => undefined, onPrintBatch: () => undefined, onPrintUnits: () => undefined,
      })
    );
    expect(fgScanReadHtml).not.toContain('Scan Masuk');
    expect(fgScanReadHtml).not.toContain('Prosedur Pasca Uap');
  });

  it('PT-4, PT-5 & Item 6: SJ Retur A4 gated to Gudang/Owner/Finance, truthful signature attribution, MasterPekerjaModal read-only & role-accurate EmptyStates', () => {
    let state = createInitialAloraState();
    const owner = state.users.find((u) => u.role === 'owner')!;
    const finance = state.users.find((u) => u.role === 'admin_finance')!;
    const koord = state.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = state.users.find((u) => u.role === 'admin_gudang')!;

    const sjRes = applyCreateSuratJalanRetur(state, gudang, { supplierName: 'PT Tekstil Bandung Jaya', rollIds: ['roll-002'] });
    expect(sjRes.ok).toBe(true);
    state = sjRes.data!.next;
    const sj = sjRes.data!.sj;
    const motifMap = new Map(state.fabricMotifs.map((m) => [m.id, m]));

    for (const actor of [gudang, owner, finance, koord]) {
      const canWrite = hasRoleCapability(actor, 'admin_gudang');
      const canSettle = hasRoleCapability(actor, 'admin_finance');
      const commonProps = {
        suratJalans: state.suratJalanReturs, fabricRolls: state.fabricRolls, motifMap,
        canWrite, canSettle, showFinancials: canViewFinancials(actor), currentUser: actor,
        onPrint: () => undefined, onShip: () => undefined, onSettle: () => undefined,
      };
      const desktop = renderToStaticMarkup(React.createElement(SjReturDesktopTable, commonProps));
      const mobile = renderToStaticMarkup(React.createElement(SjReturMobileList, commonProps));

      if (actor.role === 'koordinator_produksi') {
        expect(desktop).not.toContain('Cetak A4');
        expect(desktop).not.toContain('>Aksi</th>');
        expect(mobile).not.toContain('Surat Jalan A4');
        expect(mobile).not.toContain('<div class="flex flex-wrap gap-2"></div>');
      } else {
        expect(desktop).toContain('Cetak A4');
        expect(desktop).toContain('>Aksi</th>');
        expect(mobile).toContain('Surat Jalan A4');
      }
      if (actor.role === 'admin_gudang') expect(desktop).toContain('Selesai Dikirim');
      else expect(desktop).not.toContain('Selesai Dikirim');
    }

    const sjRolls = state.fabricRolls.filter((r) => sj.rollIds.includes(r.id));
    const ownerPrintHtml = renderWithStoreUser(
      state, owner,
      React.createElement(SuratJalanReturPrintModal, {
        sj, rolls: sjRolls, motifMap, actorName: owner.fullName, isWarehouseActor: false, onClose: () => undefined,
      })
    );
    expect(ownerPrintHtml).toContain('Admin Gudang Alora');
    expect(ownerPrintHtml).not.toContain(owner.fullName);

    const gudangPrintHtml = renderWithStoreUser(
      state, gudang,
      React.createElement(SuratJalanReturPrintModal, {
        sj, rolls: sjRolls, motifMap, actorName: gudang.fullName, isWarehouseActor: true, onClose: () => undefined,
      })
    );
    expect(gudangPrintHtml).toContain(gudang.fullName);

    const workerModalReadHtml = renderToStaticMarkup(
      React.createElement(MasterPekerjaModal, {
        open: true, canWrite: false, workers: [],
        onUpsertWorker: () => ({ ok: false, message: 'blocked' }), onFeedback: () => undefined, onClose: () => undefined,
      })
    );
    expect(workerModalReadHtml).not.toContain('<form');
    expect(workerModalReadHtml).not.toContain('pada formulir');

    const emptyBtnReadHtml = renderToStaticMarkup(
      React.createElement(ButtoningTrackingTable, {
        canWrite: false, spks: state.spks, spkMotifs: state.spkMotifs,
        fabricMotifs: state.fabricMotifs, workers: state.workers, buttoningAssignments: [], qcInspections: [],
      })
    );
    expect(emptyBtnReadHtml).not.toContain('panel Proses Kancing di atas');

    const emptySjProps = {
      suratJalans: [], fabricRolls: state.fabricRolls, motifMap,
      canWrite: false, showFinancials: false, currentUser: koord,
      onPrint: () => undefined, onSettle: () => undefined,
    };
    expect(renderToStaticMarkup(React.createElement(SjReturDesktopTable, emptySjProps))).not.toContain('Pilih roll pada Karantina Retur');
    expect(renderToStaticMarkup(React.createElement(SjReturMobileList, emptySjProps))).not.toContain('Pilih roll pada Karantina Retur');
  });

  it('PT-6 core guards: rejects unauthorized actors and permits authorized + extraCapabilities actors on the 7 target actions', () => {
    const seed = createInitialAloraState();
    const owner = seed.users.find((u) => u.role === 'owner')!;
    const koord = seed.users.find((u) => u.role === 'koordinator_produksi')!;
    const gudang = seed.users.find((u) => u.role === 'admin_gudang')!;
    const produksi = seed.users.find((u) => u.role === 'admin_produksi')!;
    const inventory = seed.users.find((u) => u.role === 'admin_inventory')!;

    expect(applyAssignSewingWork(seed, owner, { spkMotifId: 'spkm-001-floral', workerId: 'wrk-elis', assignedPcs: 2 }).ok).toBe(false);
    expect(applyAssignButtoning(seed, owner, { spkMotifId: 'spkm-001-floral', mode: 'combined', lubangWorkerId: 'wrk-knc-yani', pasangWorkerId: 'wrk-knc-yani', qtyPcs: 2 }).ok).toBe(false);
    expect(applyRecordQcInspection(seed, owner, { sewingAssignmentId: 'sew-002', buttoningAssignmentId: 'btn-002', passedGradeAPcs: 2, reworkSeamPcs: 0, reworkPanelPcs: 0, permakMetersUsed: 0, gradeBKainPcs: 0, gradeBJahitPcs: 0 }).ok).toBe(false);
    expect(applyRecordSteamHandover(seed, owner, { spkMotifId: 'spkm-001-polka', steamedPcs: 2, trackingMode: 'batch' }).ok).toBe(false);
    expect(applyReceiveFabricRolls(seed, owner, { fabricTypeId: 'ft-rayon-twill', motifName: 'Uji', colorVariant: 'Navy', supplierName: 'PT A', rackLocation: 'RAK-A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 20000 }).ok).toBe(false);
    expect(applyCreateMultiMotifSpk(seed, produksi, { modelId: 'mdl-melisa', motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 1 }] }).ok).toBe(false);
    expect(applyInventoryTransaction(seed, owner, { itemId: 'inv-kancing-mutiara', txType: 'in', qty: 10 }).ok).toBe(false);

    expect(applyCreateMultiMotifSpk(seed, koord, { modelId: 'mdl-melisa', motifs: [{ motifId: 'mtf-polka-navy', targetRolls: 1 }] }).ok).toBe(true);
    expect(applyAssignSewingWork(seed, produksi, { spkMotifId: 'spkm-001-floral', workerId: 'wrk-elis', assignedPcs: 2 }).ok).toBe(true);
    expect(applyReceiveFabricRolls(seed, gudang, { fabricTypeId: 'ft-rayon-twill', motifName: 'Uji Sah', colorVariant: 'Navy', supplierName: 'PT A', rackLocation: 'RAK-A1', rollCount: 1, yardPerRoll: 50, pricePerYardRp: 20000 }).ok).toBe(true);
    expect(applyInventoryTransaction(seed, inventory, { itemId: 'inv-kancing-mutiara', txType: 'in', qty: 10 }).ok).toBe(true);
  });
});
