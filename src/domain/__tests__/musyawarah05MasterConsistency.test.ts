import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConfirmDialog, FeedbackBanner } from '../../components/shared';
import { SpkMotifRowsEditor } from '../../features/spk-koordinator/SpkMotifRowsEditor';
import { createBlankAloraState, createInitialAloraState } from '../../data/seedIndex';
import { applyAdminAndPayrollHelpers } from '../../store/adminAndPayrollActions';
import {
  applyAddFabricType,
  applyScanInFabricRolls,
  applyUpdateSuratJalanStatus,
} from '../../store/fabricActions';
import {
  applyAddInventoryItem,
  applyEditInventoryItem,
} from '../../store/inventoryActions';
import { applyFlagDefectiveRollAtCutting } from '../../store/spkAndSewingActions';
import type { AloraDataset } from '../../store/storeTypes';
import type { FabricRollStatus, SupplierReturnStatus } from '../../types';
import {
  formatFabricRollStatus,
  formatSupplierReturnStatus,
} from '../../utils/formatters';
import { calculateFactoryValuation } from '../valuationEngine';

const RAW_SNAKE_ENUMS = [
  'pending_scan_in',
  'in_stock',
  'issued_to_cutting',
  'consumed_in_spk',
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

describe('Musyawarah 05 — Master Consistency, Enum Labels & Shared UI Guards', () => {
  describe('Duplicate code rejection across all 4 master entities (case-insensitive + trimmed)', () => {
    it('rejects duplicate fabricType code and names the existing fabric type', () => {
      const state0 = createBlankAloraState();
      const first = applyAddFabricType(state0, 'ktn-01', 'Katun Rayon Premium');
      expect(first.ok).toBe(true);

      const dup = applyAddFabricType(first.data!.next, '  KTN-01 ', 'Katun Duplikat');
      expect(dup.ok).toBe(false);
      expect(dup.message).toBe(
        'Kode jenis bahan KTN-01 sudah digunakan oleh Katun Rayon Premium.'
      );
    });

    it('rejects duplicate inventory skuCode on add and edit, naming existing item', () => {
      const state0 = createBlankAloraState();
      const invUser = state0.users.find((u) => u.role === 'admin_inventory')!;

      const add1 = applyAddInventoryItem(state0, {
        skuCode: 'acc-901', name: 'Resleting Jepang 50cm',
        category: 'aksesoris', unit: 'pcs', minStock: 20, unitPriceRp: 2500,
      });
      expect(add1.ok).toBe(true);

      const dupAdd = applyAddInventoryItem(add1.data!.next, {
        skuCode: '  ACC-901  ', name: 'Resleting Duplikat',
        category: 'aksesoris', unit: 'pcs', minStock: 10, unitPriceRp: 2000,
      });
      expect(dupAdd.ok).toBe(false);
      expect(dupAdd.message).toBe(
        'Kode SKU ACC-901 sudah digunakan oleh Resleting Jepang 50cm.'
      );

      const add2 = applyAddInventoryItem(add1.data!.next, {
        skuCode: 'ACC-902', name: 'Kancing Mutiara 12mm',
        category: 'aksesoris', unit: 'lusin', minStock: 15, unitPriceRp: 4500,
      });
      expect(add2.ok).toBe(true);
      const { next: state2, item: item2 } = add2.data!;

      const dupEdit = applyEditInventoryItem(state2, invUser, {
        itemId: item2.id, skuCode: ' acc-901 ', name: 'Kancing Mutiara 12mm',
        category: 'aksesoris', unit: 'lusin', minStock: 15, unitPriceRp: 4500,
      });
      expect(dupEdit.ok).toBe(false);
      expect(dupEdit.message).toBe(
        'Kode SKU ACC-901 sudah digunakan oleh Resleting Jepang 50cm.'
      );

      const editSelf = applyEditInventoryItem(state2, invUser, {
        itemId: item2.id, skuCode: 'acc-902', name: 'Kancing Mutiara 14mm',
        category: 'aksesoris', unit: 'lusin', minStock: 15, unitPriceRp: 5000,
      });
      expect(editSelf.ok).toBe(true);
      expect(editSelf.data!.item.name).toBe('Kancing Mutiara 14mm');
    });

    it('rejects duplicate modelCode in upsert_model and names the existing model', () => {
      const state0 = createBlankAloraState();
      const owner = state0.users.find((u) => u.role === 'owner')!;
      const payload = {
        modelCode: 'mdl-77', modelName: 'Gamis Alinea', category: 'Gamis',
        closureType: 'zipper' as const, titikKancing: 0,
        sewingRateRp: 7500, cmtRateRp: 9000,
        lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 135000,
      };
      const first = applyAdminAndPayrollHelpers(state0, owner, { kind: 'upsert_model', payload });
      expect(first.ok).toBe(true);

      const dup = applyAdminAndPayrollHelpers(first.data!.next, owner, {
        kind: 'upsert_model',
        payload: { ...payload, modelCode: '  MDL-77 ', modelName: 'Gamis Duplikat' },
      });
      expect(dup.ok).toBe(false);
      expect(dup.message).toBe('Kode model MDL-77 sudah digunakan oleh Gamis Alinea.');
    });

    it('rejects duplicate workerCode in upsert_worker and names the existing worker', () => {
      const state0 = createBlankAloraState();
      const owner = state0.users.find((u) => u.role === 'owner')!;
      const first = applyAdminAndPayrollHelpers(state0, owner, {
        kind: 'upsert_worker', workerCode: 'jht-099', fullName: 'Asep Sudrajat',
        workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '08123456789',
      });
      expect(first.ok).toBe(true);

      const dup = applyAdminAndPayrollHelpers(first.data!.next, owner, {
        kind: 'upsert_worker', workerCode: ' JHT-099  ', fullName: 'Asep Duplikat',
        workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok B', phone: '08129999999',
      });
      expect(dup.ok).toBe(false);
      expect(dup.message).toBe('Kode pekerja JHT-099 sudah digunakan oleh Asep Sudrajat.');
    });
  });

  describe('OBS-5 granular empty validation (Inventory & FabricType)', () => {
    it('returns field-specific messages for applyAddInventoryItem & applyEditInventoryItem', () => {
      const state0 = createInitialAloraState();
      const actor = state0.users.find((u) => u.role === 'admin_inventory')!;
      const itemId = state0.inventoryItems[0].id;
      const base = { category: 'aksesoris' as const, unit: 'pcs', minStock: 5, unitPriceRp: 1000 };

      expect(applyAddInventoryItem(state0, { ...base, skuCode: '  ', name: '  ' }))
        .toEqual({ ok: false, message: 'Kode barang dan nama barang wajib diisi.' });
      expect(applyAddInventoryItem(state0, { ...base, skuCode: '', name: 'Benang Obras' }))
        .toEqual({ ok: false, message: 'Kode barang wajib diisi.' });
      expect(applyAddInventoryItem(state0, { ...base, skuCode: 'ACC-NEW', name: '  ' }))
        .toEqual({ ok: false, message: 'Nama barang wajib diisi.' });

      expect(applyEditInventoryItem(state0, actor, { ...base, itemId, skuCode: '', name: '' }))
        .toEqual({ ok: false, message: 'Kode barang dan nama barang wajib diisi.' });
      expect(applyEditInventoryItem(state0, actor, { ...base, itemId, skuCode: ' ', name: 'Valid' }))
        .toEqual({ ok: false, message: 'Kode barang wajib diisi.' });
      expect(applyEditInventoryItem(state0, actor, { ...base, itemId, skuCode: 'ACC-ED', name: '' }))
        .toEqual({ ok: false, message: 'Nama barang wajib diisi.' });
    });

    it('returns field-specific messages for applyAddFabricType', () => {
      const state0 = createBlankAloraState();
      expect(applyAddFabricType(state0, ' ', ' '))
        .toEqual({ ok: false, message: 'Kode dan nama jenis bahan wajib diisi.' });
      expect(applyAddFabricType(state0, '', 'Rayon Twill'))
        .toEqual({ ok: false, message: 'Kode jenis bahan wajib diisi.' });
      expect(applyAddFabricType(state0, 'RYN', '   '))
        .toEqual({ ok: false, message: 'Nama jenis bahan wajib diisi.' });
    });
  });

  describe('F-QA7-01 human-readable status labels with zero raw snake_case leaks', () => {
    it('formats every SupplierReturnStatus and FabricRollStatus cleanly', () => {
      const sjCases: Array<[SupplierReturnStatus, string]> = [
        ['karantina_retur', 'Di Rak Retur'],
        ['dikirim_ke_supplier', 'Dikirim ke Supplier'],
        ['selesai_retur', 'Selesai Retur'],
      ];
      for (const [status, expected] of sjCases) {
        expect(formatSupplierReturnStatus(status)).toBe(expected);
      }

      const rollCases: Array<[FabricRollStatus, string]> = [
        ['pending_scan_in', 'Menunggu Scan Masuk'],
        ['in_stock', 'Tersedia di Rak'],
        ['issued_to_cutting', 'Di Meja Cutting'],
        ['consumed_in_spk', 'Terpakai SPK'],
        ['menunggu_terima_retur', 'Menunggu Dijemput (Retur)'],
        ['karantina_retur', 'Di Rak Retur (Siap SJ)'],
        ['dikirim_ke_supplier', 'Dikirim ke Supplier'],
        ['selesai_retur', 'Selesai Retur'],
      ];
      for (const [status, expected] of rollCases) {
        expect(formatFabricRollStatus(status)).toBe(expected);
      }
    });

    it('emits human-readable labels in applyUpdateSuratJalanStatus across both stages with zero snake_case leaks', () => {
      const state0 = createInitialAloraState();
      const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
      const finance = state0.users.find((u) => u.role === 'admin_finance')!;
      const sjId = 'sjr-test-1';
      let current: AloraDataset = {
        ...state0,
        suratJalanReturs: [{
          id: sjId, sjNumber: 'SJR-ALR-0001', supplierName: 'PT Tekstil Nusantara',
          status: 'karantina_retur', settlementType: 'pending',
          settlementAmountRp: 500000, rollIds: [], createdAt: '2026-12-01T08:00:00.000Z',
        }],
      };

      const res1 = applyUpdateSuratJalanStatus(current, gudang, { sjId, status: 'dikirim_ke_supplier' });
      expect(res1.ok).toBe(true);
      expect(res1.message).toContain('Dikirim ke Supplier');
      current = res1.data!;

      const res2 = applyUpdateSuratJalanStatus(current, finance, {
        sjId, status: 'selesai_retur', settlementType: 'credit_note', settlementAmountRp: 500000,
      });
      expect(res2.ok).toBe(true);
      expect(res2.message).toContain('Selesai Retur');

      for (const res of [res1, res2]) {
        for (const raw of RAW_SNAKE_ENUMS) {
          expect(res.message).not.toContain(raw);
          expect(res.data!.auditLogs[0].summary).not.toContain(raw);
        }
      }
    });

    it('emits human-readable roll statuses in applyScanInFabricRolls & applyFlagDefectiveRollAtCutting', () => {
      const state0 = createInitialAloraState();
      const gudang = state0.users.find((u) => u.role === 'admin_gudang')!;
      const produksi = state0.users.find((u) => u.role === 'admin_produksi')!;
      const inStockRoll = state0.fabricRolls.find((r) => r.status === 'in_stock')!;

      const scanInErr = applyScanInFabricRolls(state0, gudang, [inStockRoll.qrCode]);
      expect(scanInErr.ok).toBe(false);
      expect(scanInErr.message).toContain('Tersedia di Rak');

      const flagErr = applyFlagDefectiveRollAtCutting(state0, produksi, {
        qrCode: inStockRoll.qrCode, yardReturned: 5, defectReason: 'Belang',
      });
      expect(flagErr.ok).toBe(false);
      expect(flagErr.message).toContain('Tersedia di Rak');

      for (const raw of RAW_SNAKE_ENUMS) {
        expect(scanInErr.message).not.toContain(raw);
        expect(flagErr.message).not.toContain(raw);
      }
    });
  });

  describe('Shared ConfirmDialog warnings & FeedbackBanner SSR markup', () => {
    it('renders non-blocking soft warnings in ConfirmDialog while keeping confirm enabled', () => {
      const html = renderToStaticMarkup(
        React.createElement(ConfirmDialog, {
          open: true,
          title: 'Konfirmasi Simpan',
          description: 'Pastikan data sudah sesuai.',
          confirmLabel: 'Ya, Simpan',
          warnings: [
            'Harga per yard Rp 500 lebih rendah dari kisaran wajar.',
            'Periksa kembali satuan roll sebelum menyimpan.',
          ],
          onConfirm: () => {},
          onCancel: () => {},
        })
      );
      expect(html).toContain('Catatan Kewajaran (Tidak Memblokir)');
      expect(html).toContain('Harga per yard Rp 500 lebih rendah dari kisaran wajar.');
      expect(html).toContain('Ya, Simpan');
      expect(html).not.toContain('disabled');

      const plainHtml = renderToStaticMarkup(
        React.createElement(ConfirmDialog, {
          open: true, title: 'Konfirmasi Biasa', description: 'Tanpa peringatan.',
          onConfirm: () => {}, onCancel: () => {},
        })
      );
      expect(plainHtml).not.toContain('Catatan Kewajaran (Tidak Memblokir)');
    });

    it('renders accessible FeedbackBanner SSR markup with z-40 and role="alert" / "status"', () => {
      const errHtml = renderToStaticMarkup(
        React.createElement(FeedbackBanner, {
          feedback: { ok: false, message: 'Kode SKU ACC-01 sudah digunakan.' },
          onDismiss: () => {},
        })
      );
      expect(errHtml).toContain('role="alert"');
      expect(errHtml).toContain('aria-live="assertive"');
      expect(errHtml).toContain('z-40');
      expect(errHtml).toContain('aria-label="Tutup notifikasi"');
      expect(errHtml).toContain('h-11 w-11');
      expect(errHtml).toContain('Kode SKU ACC-01 sudah digunakan.');

      const okHtml = renderToStaticMarkup(
        React.createElement(FeedbackBanner, {
          feedback: { ok: true, text: 'Master barang tersimpan.' },
          onDismiss: () => {},
        })
      );
      expect(okHtml).toContain('role="status"');
      expect(okHtml).toContain('aria-live="polite"');
      expect(okHtml).toContain('z-40');
      expect(okHtml).toContain('Master barang tersimpan.');

      const emptyHtml = renderToStaticMarkup(
        React.createElement(FeedbackBanner, { feedback: null, onDismiss: () => {} })
      );
      expect(emptyHtml).toBe('');
    });

    it('renders explicit non-blocking plan guidance in SpkMotifRowsEditor when target exceeds rack stock', () => {
      const state0 = createInitialAloraState();
      const motif = state0.fabricMotifs[0];
      const stats = new Map([[motif.id, { inStockRolls: 2, inStockYards: 180, pendingRolls: 0, fabricName: 'Rayon Twill' }]]);
      const html = renderToStaticMarkup(
        React.createElement(SpkMotifRowsEditor, {
          activeMotifs: [motif],
          motifRows: [{ rowKey: 'r1', motifId: motif.id, targetRolls: 3 }],
          motifStockStats: stats,
          totalTargetRolls: 3,
          onAddRow: () => {},
          onChangeMotif: () => {},
          onChangeTargetRolls: () => {},
          onRemoveRow: () => {},
        })
      );
      expect(html).toContain('Target melebihi stok rak (');
      expect(html).toContain('>2</span> roll tersedia)');
      expect(html).toContain('SPK tetap dapat diterbitkan sebagai rencana');
      expect(html).toContain('kontrol stok berlaku saat scan-out rak.');
    });
  });

  describe('Zero-leak valuation invariant after valid & rejected master mutations', () => {
    it('maintains conservationDriftExactRp === 0 across valid and rejected master operations', () => {
      let state = createInitialAloraState();
      const owner = state.users.find((u) => u.role === 'owner')!;
      expect(computeValuation(state).conservationDriftExactRp).toBe(0);

      const ftOk = applyAddFabricType(state, 'SLK-99', 'Sutra Alora');
      expect(ftOk.ok).toBe(true);
      state = ftOk.data!.next;
      expect(applyAddFabricType(state, 'slk-99', 'Duplikat').ok).toBe(false);

      const invOk = applyAddInventoryItem(state, {
        skuCode: 'ACC-999', name: 'Label Woven Alora',
        category: 'aksesoris', unit: 'pcs', minStock: 100, unitPriceRp: 750,
      });
      expect(invOk.ok).toBe(true);
      state = invOk.data!.next;
      expect(
        applyAddInventoryItem(state, {
          skuCode: 'acc-999', name: 'Duplikat',
          category: 'aksesoris', unit: 'pcs', minStock: 10, unitPriceRp: 500,
        }).ok
      ).toBe(false);

      const mdlOk = applyAdminAndPayrollHelpers(state, owner, {
        kind: 'upsert_model',
        payload: {
          modelCode: 'MDL-999', modelName: 'Dress Silk Edition', category: 'Dress',
          closureType: 'zipper', titikKancing: 0, sewingRateRp: 12000, cmtRateRp: 14500,
          lubangRatePerTitikRp: 0, pasangRatePerTitikRp: 0, sellingPriceEstimateRp: 245000,
        },
      });
      expect(mdlOk.ok).toBe(true);
      state = mdlOk.data!.next;

      const wrkOk = applyAdminAndPayrollHelpers(state, owner, {
        kind: 'upsert_worker', workerCode: 'JHT-999', fullName: 'Dewi Kartika',
        workerType: 'penjahit_internal', mandorGroup: 'Mandor Blok A', phone: '0812000999',
      });
      expect(wrkOk.ok).toBe(true);
      state = wrkOk.data!.next;

      expect(computeValuation(state).conservationDriftExactRp).toBe(0);
    });
  });
});
