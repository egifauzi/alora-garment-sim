import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createInitialAloraState } from '../../data/seedIndex';
import { InventoryActionModal } from '../../features/aksesoris/InventoryActionModal';
import { NewFabricTypeForm } from '../../features/gudang-kain/FabricGrnRollEditor';
import {
  applyAddFabricType,
  applyCreateSuratJalanRetur,
  applySetFabricTypeActive,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import {
  applyAddInventoryItem,
  applyEditInventoryItem,
} from '../../store/inventoryActions';
import type { AloraDataset } from '../../store/storeTypes';
import { AloraStoreProvider } from '../../store/useAloraStore';
import type { SupplierReturnStatus } from '../../types';
import {
  calculateFactoryValuation,
  getReconciledAssetDisplayBuckets,
} from '../valuationEngine';

const RAW_SUPPLIER_RETURN_ENUMS: ReadonlyArray<SupplierReturnStatus> = [
  'karantina_retur',
  'dikirim_ke_supplier',
  'selesai_retur',
];

function computeValuation(state: AloraDataset) {
  return calculateFactoryValuation({
    models: state.models,
    motifs: state.fabricMotifs,
    rolls: state.fabricRolls,
    spks: state.spks,
    spkMotifs: state.spkMotifs,
    qcInspections: state.qcInspections,
    fgBatches: state.fgBatches,
    outboundLogs: state.outboundLogs,
    customerReturns: state.customerReturns,
    inventoryItems: state.inventoryItems,
    inventoryTransactions: state.inventoryTransactions,
    pieceRateLedger: state.pieceRateLedger,
    wasteLogs: state.wasteLogs,
  });
}

describe('QA Round 7 — Seeded Master Data Consistency & Supplier-Return Label Regressions (F-QA7-01 .. F-QA7-04)', () => {
  describe('F-QA7-01 — Supplier-return status label in toast & audit (zero raw enum leak)', () => {
    it('formats SJR-ALR-0001 transitions on seeded roll ALR-R-000102 with human labels and zero snake_case leaks', () => {
      const state0 = createInitialAloraState();
      const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
      const finance = state0.users.find((u) => u.role === 'admin_finance')!;
      const quarantineRoll = state0.fabricRolls.find((r) => r.qrCode === 'ALR-R-000102')!;
      expect(quarantineRoll.status).toBe('karantina_retur');

      const created = applyCreateSuratJalanRetur(state0, gudang, {
        supplierName: quarantineRoll.supplierName,
        rollIds: [quarantineRoll.id],
        notes: 'Retur 80 yard belang tengah roll',
      });
      expect(created.ok).toBe(true);
      expect(created.data!.sj.sjNumber).toBe('SJR-ALR-0001');
      expect(created.message).toBe('Surat Jalan Retur SJR-ALR-0001 berhasil dibuat.');

      const sjId = created.data!.sj.id;
      const toShipped = applyUpdateSuratJalanStatus(created.data!.next, gudang, {
        sjId,
        status: 'dikirim_ke_supplier',
      });
      expect(toShipped.ok).toBe(true);
      expect(toShipped.message).toBe('Status retur SJR-ALR-0001 diperbarui menjadi Dikirim ke Supplier.');
      expect(toShipped.data!.auditLogs[0].summary).toBe('Update SJR-ALR-0001 -> Dikirim ke Supplier');

      const toDone = applyUpdateSuratJalanStatus(toShipped.data!, finance, {
        sjId,
        status: 'selesai_retur',
        settlementType: 'refund',
        settlementAmountRp: created.data!.sj.settlementAmountRp,
      });
      expect(toDone.ok).toBe(true);
      expect(toDone.message).toBe('Status retur SJR-ALR-0001 diperbarui menjadi Selesai Retur.');
      expect(toDone.data!.auditLogs[0].summary).toBe('Update SJR-ALR-0001 -> Selesai Retur');

      const allMessages = [created.message, toShipped.message, toDone.message];
      const allSummaries = [
        created.data!.next.auditLogs[0].summary,
        toShipped.data!.auditLogs[0].summary,
        toDone.data!.auditLogs[0].summary,
      ];
      for (const raw of RAW_SUPPLIER_RETURN_ENUMS) {
        for (const msg of allMessages) expect(msg).not.toContain(raw);
        for (const summary of allSummaries) expect(summary).not.toContain(raw);
      }
    });
  });

  describe('F-QA7-02 — Master Jenis Bahan uniqueness guard on create (seeded RTWL)', () => {
    it('rejects duplicate RTWL (exact & case/whitespace variants), guides archived codes, and accepts unique VOAL', () => {
      const state0 = createInitialAloraState();
      const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
      const initialCount = state0.fabricTypes.length;

      const dupExact = applyAddFabricType(state0, 'RTWL', 'Rayon Twill Kedua');
      expect(dupExact.ok).toBe(false);
      expect(dupExact.message).toBe('Kode jenis bahan RTWL sudah digunakan oleh Rayon Twill Premium.');
      expect(state0.fabricTypes).toHaveLength(initialCount);

      const dupLowerPadded = applyAddFabricType(state0, ' rtwl ', 'Rayon Twill Duplikat');
      expect(dupLowerPadded.ok).toBe(false);
      expect(dupLowerPadded.message).toBe('Kode jenis bahan RTWL sudah digunakan oleh Rayon Twill Premium.');

      const poplin = state0.fabricTypes.find((ft) => ft.code === 'PPLN')!;
      const archived = applySetFabricTypeActive(state0, gudang, poplin.id, false);
      expect(archived.ok).toBe(true);

      const dupArchived = applyAddFabricType(archived.data!, ' ppln ', 'Poplin Baru');
      expect(dupArchived.ok).toBe(false);
      expect(dupArchived.message).toBe(
        'Kode jenis bahan PPLN sudah terdaftar di Arsip (Katun Poplin Print). Pulihkan melalui Kelola Jenis Bahan.'
      );
      expect(archived.data!.fabricTypes).toHaveLength(initialCount);

      const uniqueAdd = applyAddFabricType(state0, ' voal ', 'Katun Voal Premium');
      expect(uniqueAdd.ok).toBe(true);
      expect(uniqueAdd.data!.fabricType.code).toBe('VOAL');
      expect(uniqueAdd.data!.next.fabricTypes).toHaveLength(initialCount + 1);
    });

    it('renders accessible Kode Jenis Bahan input and Simpan Jenis Bahan submit button in NewFabricTypeForm', () => {
      const html = renderToStaticMarkup(
        React.createElement(NewFabricTypeForm, {
          onAdd: () => ({ ok: true, message: 'OK' }),
          onClose: () => {},
        })
      );
      expect(html).toContain('Kode Jenis Bahan');
      expect(html).toContain('aria-required="true"');
      expect(html).toContain('Simpan Jenis Bahan');
    });
  });

  describe('F-QA7-03 — Master Barang Aksesoris uniqueness guard on create (seeded ACC-KNC-14)', () => {
    it('rejects duplicate ACC-KNC-14 (exact & case/whitespace variants) before saving and accepts unique ACC-RES-99', () => {
      const state0 = createInitialAloraState();
      const initialCount = state0.inventoryItems.length;

      const dupExact = applyAddInventoryItem(state0, {
        skuCode: 'ACC-KNC-14', name: 'Kancing Kemeja Duplikat',
        category: 'aksesoris', unit: 'pcs', minStock: 100, unitPriceRp: 150,
      });
      expect(dupExact.ok).toBe(false);
      expect(dupExact.message).toBe('Kode SKU ACC-KNC-14 sudah digunakan oleh Kancing Kemeja Navy 14mm.');
      expect(state0.inventoryItems).toHaveLength(initialCount);

      const dupLowerPadded = applyAddInventoryItem(state0, {
        skuCode: ' acc-knc-14 ', name: 'Kancing Kemeja Variasi Spasi',
        category: 'aksesoris', unit: 'pcs', minStock: 100, unitPriceRp: 150,
      });
      expect(dupLowerPadded.ok).toBe(false);
      expect(dupLowerPadded.message).toBe('Kode SKU ACC-KNC-14 sudah digunakan oleh Kancing Kemeja Navy 14mm.');

      const uniqueAdd = applyAddInventoryItem(state0, {
        skuCode: ' acc-res-99 ', name: 'Resleting Jaket Kuningan 60cm',
        category: 'aksesoris', unit: 'pcs', minStock: 80, unitPriceRp: 3200,
      });
      expect(uniqueAdd.ok).toBe(true);
      expect(uniqueAdd.data!.item.skuCode).toBe('ACC-RES-99');
      expect(uniqueAdd.data!.next.inventoryItems).toHaveLength(initialCount + 1);
    });
  });

  describe('F-QA7-04 — Edit Master Aksesoris colliding code rejection & non-colliding self-edit', () => {
    it('rejects editing SPR-JRM-DB1 into colliding ACC-KNC-14 while allowing self-edit of ACC-KNC-14', () => {
      const state0 = createInitialAloraState();
      const invActor = state0.users.find((u) => u.role === 'admin_inventory')!;
      const jarum = state0.inventoryItems.find((i) => i.skuCode === 'SPR-JRM-DB1')!;
      const kancing = state0.inventoryItems.find((i) => i.skuCode === 'ACC-KNC-14')!;

      const collidingEdit = applyEditInventoryItem(state0, invActor, {
        itemId: jarum.id, skuCode: ' acc-knc-14 ', name: jarum.name,
        category: jarum.category, unit: jarum.unit, minStock: jarum.minStock, unitPriceRp: jarum.unitPriceRp,
      });
      expect(collidingEdit.ok).toBe(false);
      expect(collidingEdit.message).toBe('Kode SKU ACC-KNC-14 sudah digunakan oleh Kancing Kemeja Navy 14mm.');
      expect(state0.inventoryItems.find((i) => i.id === jarum.id)?.skuCode).toBe('SPR-JRM-DB1');

      const selfEdit = applyEditInventoryItem(state0, invActor, {
        itemId: kancing.id, skuCode: ' acc-knc-14 ', name: 'Kancing Kemeja Navy 14mm (Seri Baru)',
        category: kancing.category, unit: kancing.unit, minStock: 600, unitPriceRp: kancing.unitPriceRp,
      });
      expect(selfEdit.ok).toBe(true);
      expect(selfEdit.data!.item.skuCode).toBe('ACC-KNC-14');
      expect(selfEdit.data!.item.minStock).toBe(600);
      expect(selfEdit.data!.item.currentStock).toBe(kancing.currentStock);
    });

    it('SSR-renders InventoryActionModal in edit_item mode inside AloraStoreProvider with accessible chrome', () => {
      const state0 = createInitialAloraState();
      const jarum = state0.inventoryItems.find((i) => i.skuCode === 'SPR-JRM-DB1')!;
      const html = renderToStaticMarkup(
        React.createElement(
          AloraStoreProvider,
          null,
          React.createElement(InventoryActionModal, {
            modal: { kind: 'edit_item', item: jarum },
            onNotify: () => {},
            onClose: () => {},
          })
        )
      );
      expect(html).toContain('role="dialog"');
      expect(html).toContain('Edit Master Barang Aksesoris / Sparepart');
      expect(html).toContain('Lanjut Konfirmasi');
      expect(html).toContain('text-alora-gold-muted');
      expect(html).not.toContain('text-slate-300');
    });
  });

  describe('Canonical Simulation Baseline Invariance', () => {
    it('preserves Total Aset Rp 19.834.200 / 150 units / Selisih Rp 0 on createInitialAloraState()', () => {
      const state0 = createInitialAloraState();
      const report = computeValuation(state0);
      const buckets = getReconciledAssetDisplayBuckets(report);

      let cutPcs = 0;
      let accountedPcs = 0;
      for (const mb of report.motifBreakdowns) {
        cutPcs += mb.cutPcs;
        accountedPcs +=
          mb.preQcPcs + mb.transitGradeAPcs + mb.transitGradeBPcs + mb.returnPendingQcPcs +
          mb.fgReadyGradeAPcs + mb.fgReadyGradeBPcs + mb.netShippedGradeAPcs + mb.netShippedGradeBPcs;
      }

      expect(buckets.totalFactoryAssetRp).toBe(19_834_200);
      expect(cutPcs).toBe(150);
      expect(accountedPcs).toBe(150);
      expect(report.conservationDriftExactRp).toBe(0);
    });
  });
});
